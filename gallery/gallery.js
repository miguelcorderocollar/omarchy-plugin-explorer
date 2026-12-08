// 1:1 port of /usr/share/omarchy/shell/plugins/dev-gallery/GalleryPanel.qml.
// Section order, copy, sizes and the single-cursor model follow the QML; keep
// it mechanical so a diff against the QML stays readable.
import {
  Color, Style, Border, Util, Qt, px, el, item, surface, cssColor, Live,
  Item, Text, Row, Column, Grid,
} from "../kit/core.js";
import {
  Button, ButtonGroup, PanelActionButton, PanelToolTip, PanelSectionHeader, PanelSeparator,
  CursorSurface, PanelSlider, TextField, NumberField, Toggle, ToggleSwitch, Dropdown,
  SearchableDropdown,
} from "../kit/controls.js";
import { darker, rgba } from "../kit/qt.js";

// Gallery root state (GalleryPanel's root properties).
const root = {
  focusSection: "cursor-surface",
  selectedIndex: 0,
  choiceDemoValue: "top",
  toggleDemoOn: true,
  toggleSquareOn: false,
  switchDemoOn: true,
  switchBusyOn: false,
  dropdownDemoValue: "Clock",
  searchableDemoValue: "",
  numberDemoValue: 15,
  demoVolume: 0.45,
};

// Sections re-render on their own when the cursor moves in or out of them.
const sections = new Map();
function setCursor(section, index) {
  if (root.focusSection === section && root.selectedIndex === index) return;
  const old = root.focusSection;
  root.focusSection = section;
  root.selectedIndex = index;
  sections.get(old)?.();
  if (old !== section) sections.get(section)?.();
}
function live(name, render) {
  return Live({}, (state, set) => {
    sections.set(name, () => set({}));
    return render();
  });
}
const has = (section, index = 0) => root.focusSection === section && root.selectedIndex === index;

export function GalleryPanel() {
  const fg = Color.foreground;
  const accent = Color.accent;
  const urgent = Color.urgent;
  const fakeBar = { foreground: Color.foreground, background: Color.background, urgent, position: "top", vertical: false, barSize: 26 };
  const dim14 = darker(fg, 1.4), dim15 = darker(fg, 1.5);

  const title = (text) => Text({ text, color: fg, font: { pixelSize: Style.font.subtitle, bold: true } });
  const desc = (text, color = dim15, size = Style.font.caption) => Text({ text, color, font: { pixelSize: size }, width: "fill", wrapMode: Text.WordWrap });
  const sectionCol = (kids) => Column({ width: "fill", spacing: Style.space(8), children: kids });
  // BorderSurface demo box: fg @ 4%, 1px border fg @ 10%, content inset 14px
  // from the box edge and rowPaddingX top and bottom.
  const demoBox = (content, { stretch = true, border = 0.10, leftMargin = Style.space(14) } = {}) => {
    const box = surface("div", "ope-demo-box", {
      rest: { fill: rgba(fg.r, fg.g, fg.b, 0.04), border: Border.flat(rgba(fg.r, fg.g, fg.b, border), 1) },
      radius: Style.cornerRadius,
    }, content);
    Object.assign(box.style, {
      width: "100%", display: "flex", flexDirection: "column", alignItems: stretch ? "stretch" : "flex-start",
      padding: `${Style.spacing.rowPaddingX}px ${stretch ? Style.space(14) : 0}px ${Style.spacing.rowPaddingX}px ${leftMargin}px`,
    });
    return box;
  };
  const innerCol = (spacing, kids) => Column({ width: "fill", spacing, children: kids });

  const header = Column({ width: "fill", spacing: Style.space(4), children: [
    Text({ text: "Omarchy shell · dev gallery", color: fg, font: { pixelSize: Style.font.iconLarge, bold: true } }),
    Text({ text: "Live previews of every type exported from qs.Ui. Use this as the visual reference when porting panels or building plugins. j/k or arrows to walk; h/l within rows; Enter to activate; Esc to close.", color: dim14, font: { pixelSize: Style.font.bodySmall }, width: "fill", wrapMode: Text.WordWrap }),
  ] });

  const conventions = sectionCol([
    title("Conventions"),
    demoBox(innerCol(Style.space(8), [
      "Theme. qs.Commons.Style exposes cornerRadius plus shared normal / hover-cursor / selected / focus state tokens (state colors, fill alphas, border widths, and border alphas), spacing tokens, typography, and bar dimensions. Focus defaults to hover-cursor; selected borders are off by default. Border widths are the theme-level on/off switch for state borders. qs.Commons.Color exposes foreground / background / accent / urgent plus per-surface roles. Components default-bind to these so a caller with no overrides matches the active theme.",
      "Single cursor. Most reusable panel primitives expose hasCursor: bool and emit hovered(bool); composed rows (including sliders) wrap their content in CursorSurface. The panel root owns cursorActive + focusSection + selectedIndex; each element binds hasCursor: root.cursorActive && root.focusSection === 'X' && root.selectedIndex === N, and onHovered flips cursorActive on while updating the same state. No initial highlight, then one highlight on screen once the keyboard or mouse enters. See plugins/panels/audio/Panel.qml for the canonical recipe.",
      "Popups + editors. Dropdown / SearchableDropdown expose popupOpen plus open() / close() / toggle(); inline TextField uses activeFocus. While any of those own the keys, set PanelKeyCatcher.blocked so the panel's cursor model freezes and the active widget handles input.",
      "Adding a component. Drop the QML in Ui/, add a line to Ui/qmldir, then add a section here using the real type (not a copy). The gallery doubles as a smoke test — if a component starts misbehaving this is the fastest place to see it.",
    ].map((t) => desc(t, dim14, Style.font.bodySmall)))),
  ]);

  const scale = [
    ["caption", Style.font.caption, "Section header text"],
    ["bodySmall", Style.font.bodySmall, "Secondary / tooltip text"],
    ["body", Style.font.body, "Default label and control text"],
    ["subtitle", Style.font.subtitle, "Row title text"],
    ["title", Style.font.title, "Card title text"],
    ["heading", Style.font.heading, "Panel heading"],
    ["display", Style.font.display, "Display text"],
    ["displayLarge", Style.font.displayLarge, "Display large"],
    ["iconSmall", Style.font.iconSmall, "  "],
    ["icon", Style.font.icon, "  "],
    ["iconLarge", Style.font.iconLarge, "  "],
  ];
  const tokenRow = (k, v) => [
    Text({ text: k, color: dim15, font: { pixelSize: Style.font.bodySmall } }),
    Text({ text: v, color: fg, font: { pixelSize: Style.font.bodySmall } }),
  ];
  const typography = sectionCol([
    title("Typography"),
    desc("Style.font.* is the shell-wide type scale. Themes ship a single [font] base-size in shell.toml; every token derives from it via a fixed multiplier, so changing base-size rescales the whole shell proportionally. There is no upper clamp. Themes can also pin individual tokens (caption, heading, display, etc.) for stylistic emphasis. The family follows the fontconfig monospace alias — set it with `omarchy font set <name>`.", dim15, Style.font.bodySmall),
    demoBox(innerCol(Style.space(10), [
      Text({ text: "Scale", color: dim14, font: { pixelSize: Style.font.caption, bold: true } }),
      ...scale.map(([key, size, sample]) => el("div", "ope-type-row", { display: "flex", alignItems: "center", width: "100%" }, [
        Column({ width: Style.space(140), spacing: Style.space(1), children: [
          Text({ text: "Style.font." + key, color: fg, font: { pixelSize: Style.font.bodySmall } }),
          Text({ text: size + " px", color: dim15, font: { pixelSize: Style.font.caption } }),
        ] }),
        Text({ text: sample, color: fg, font: { pixelSize: size }, elide: Text.ElideRight, style: { marginLeft: px(Style.space(16)), flex: "1 1 0" } }),
      ])),
      el("div", "", { height: "1px", width: "100%", background: cssColor(rgba(fg.r, fg.g, fg.b, 0.10)) }),
      Text({ text: "Theme tokens", color: dim14, font: { pixelSize: Style.font.caption, bold: true } }),
      Grid({ columns: 2, columnSpacing: Style.space(16), rowSpacing: Style.space(4), children: [
        ...tokenRow("Style.font.family", Style.font.family),
        ...tokenRow("Style.font.resolvedFamily", Style.font.resolvedFamily),
        ...tokenRow("Style.font.baseSize", Style.font.baseSize + " px"),
        ...tokenRow("Style.bar.sizeHorizontal", Style.bar.sizeHorizontal + " px"),
        ...tokenRow("Style.bar.sizeVertical", Style.bar.sizeVertical + " px"),
        ...tokenRow("Style.spacing.scale", Style.spacing.scale.toFixed(2)),
        ...tokenRow("Style.spacing.panelPadding", Style.spacing.panelPadding + " px"),
      ] }),
    ])),
  ]);

  const sectionHeader = sectionCol([
    title("PanelSectionHeader"),
    desc("Small-caps-style intro label for a section."),
    demoBox(innerCol(Style.space(6), [
      PanelSectionHeader({ text: "DNS provider", foreground: fg }),
      PanelSectionHeader({ text: "Wi-Fi networks", foreground: fg }),
      PanelSectionHeader({ text: "Playing", foreground: fg, fontSize: Style.font.bodySmall }),
    ])),
  ]);

  const separator = sectionCol([
    title("PanelSeparator"),
    desc("1px horizontal rule. Default 0.12 alpha on foreground; tweak via strength."),
    demoBox(innerCol(Style.space(12), [
      PanelSeparator({ foreground: fg }),
      PanelSeparator({ foreground: fg, strength: 0.25 }),
      PanelSeparator({ foreground: fg, strength: 0.45 }),
    ])),
  ]);

  const cursorSurface = sectionCol([
    title("CursorSurface"),
    desc("Single highlight chrome for keyboard+mouse navigable items. Press h/l (anywhere in this window) to move the demo cursor. The middle item is also marked `current` to show how the two states layer."),
    live("cursor-surface", () => demoBox(innerCol(Style.space(6), [
      "Idle row", "Currently-active row (e.g. connected wifi, default sink)", "Forget / scan / disabled-ish row",
    ].map((label, index) => CursorSurface({
      width: "fill", hasCursor: has("cursor-surface", index), current: index === 1, foreground: fg,
      fill: Style.hoverFillFor(fg, accent),
      topPadding: Style.spacing.controlGap, bottomPadding: Style.spacing.controlGap,
      onHovered: (h) => h && setCursor("cursor-surface", index),
      children: Text({ text: label, color: fg, font: { pixelSize: Style.font.body }, elide: Text.ElideRight, style: { marginInline: px(Style.space(10)) } }),
    }))))),
  ]);

  const buttonDemo = (button, caption) => Column({ spacing: Style.space(6), children: [
    item(button, { anchors: { horizontalCenter: true } }),
    Text({ text: caption, color: dim15, font: { pixelSize: Style.font.caption }, anchors: { horizontalCenter: true } }),
  ] });
  const buttons = sectionCol([
    title("Button"),
    desc("The kit's only button. State flags compose from shared tokens: hasCursor / hover paints the hover-cursor fill; active/selected add the selected fill; selected borders are off by default; bordered opts into normal/hover-cursor borders; focusable uses the same defaults as hover-cursor. Click below or press h/l to walk the demo cursor."),
    live("button", () => demoBox(Row({ spacing: Style.space(16), children: [
      buttonDemo(Button({ text: "DHCP", tooltipText: "Use DNS from DHCP", hasCursor: has("button", 0), onHovered: (h) => h && setCursor("button", 0) }), "idle"),
      buttonDemo(Button({ text: "Cloudflare", tooltipText: "Set DNS to Cloudflare", active: true, hasCursor: has("button", 1), onHovered: (h) => h && setCursor("button", 1) }), "active"),
      buttonDemo(Button({ iconText: "󰑐", tooltipText: "Refresh", horizontalPadding: Style.spacing.controlGap, verticalPadding: Style.spacing.labelGap, hasCursor: has("button", 2), onHovered: (h) => h && setCursor("button", 2) }), "icon only"),
      buttonDemo(Button({ iconText: "󰂯", text: "On", tooltipText: "Turn Bluetooth off", active: true, hasCursor: has("button", 3), onHovered: (h) => h && setCursor("button", 3) }), "icon + active"),
      buttonDemo(Button({ text: "Apply", focusable: true, bordered: true, hasCursor: has("button", 4), onHovered: (h) => h && setCursor("button", 4) }), "bordered + focusable"),
    ] }), { stretch: false })),
  ]);

  const buttonGroup = sectionCol([
    title("ButtonGroup"),
    desc("Mutually-exclusive row of Buttons. Each chip uses Button's bordered chrome; selected and cursor states come from the same shared Style tokens as every other control. Click to pick or press h/l + Enter."),
    live("button-group", () => demoBox(ButtonGroup({
      options: ["top", "right", "bottom", "left"], value: root.choiceDemoValue,
      cursorIndex: root.focusSection === "button-group" ? root.selectedIndex : -1,
      onChanged: (v) => { root.choiceDemoValue = v; root.focusSection = "button-group"; sections.get("button-group")(); },
      onHovered: (i, h) => h && setCursor("button-group", i),
    }), { stretch: false })),
  ]);

  const actionButtons = sectionCol([
    title("PanelActionButton"),
    desc("22×22 right-edge action button. Two flavors via hoverColor: default (foreground tint, e.g. confirm) and urgent (red tint, e.g. forget/unpair). Hover and click states are intrinsic; the row that owns it stays responsible for the cursor highlight."),
    live("panel-action-button", () => demoBox(Row({ spacing: Style.space(18), children: [
      PanelActionButton({ iconText: "󰄬", tooltipText: "Confirm (default flavor)", foreground: fg, hasCursor: has("panel-action-button", 0), onHovered: (h) => h && setCursor("panel-action-button", 0) }),
      PanelActionButton({ iconText: "󰅙", tooltipText: "Forget network (urgent flavor)", foreground: fg, hoverColor: urgent, hasCursor: has("panel-action-button", 1), onHovered: (h) => h && setCursor("panel-action-button", 1) }),
      PanelActionButton({ iconText: "󰄬", tooltipText: "Disabled — type a passphrase first", foreground: fg, enabled: false, hasCursor: has("panel-action-button", 2), onHovered: (h) => h && setCursor("panel-action-button", 2) }),
      PanelActionButton({ iconText: "󰒓", tooltipText: "Focusable (settings form button)", foreground: fg, fontSize: Style.font.subtitle, size: Style.space(26), focusable: true, hasCursor: has("panel-action-button", 3), onHovered: (h) => h && setCursor("panel-action-button", 3) }),
    ] }), { stretch: false })),
  ]);

  const tooltip = sectionCol([
    title("PanelToolTip"),
    desc("Hover the swatch below to see the styled tooltip. Use this whenever a custom button or row needs a hover hint."),
    live("panel-tool-tip", () => {
      const focused = root.focusSection === "panel-tool-tip";
      const swatch = surface("div", "qs-item", {
        rest: focused
          ? { fill: Style.hoverFillFor(fg, accent), border: Border.controlSpec("hover-cursor", fg, accent) }
          : { fill: Style.normalFillFor(fg, accent), border: Border.controlSpec("normal", fg, accent) },
        hover: { fill: Style.hoverFillFor(fg, accent), border: focused ? Border.controlSpec("hover-cursor", fg, accent) : Border.controlSpec("normal", fg, accent) },
        radius: Style.cornerRadius,
      }, [
        Text({ text: "hover me", color: fg, font: { pixelSize: Style.font.body }, anchors: { centerIn: true } }),
        PanelToolTip({ text: "Styled tooltip — drop into any panel", panelForeground: fg, visible: focused }),
      ]);
      Object.assign(swatch.style, { width: px(Style.space(140)), height: px(Style.space(36)), cursor: "pointer" });
      swatch.addEventListener("mouseenter", () => setCursor("panel-tool-tip", 0));
      return swatch;
    }),
  ]);

  const slider = sectionCol([
    title("Slider"),
    desc("Volume / progress slider. Drag, click anywhere on the track, or scroll the wheel."),
    live("slider", () => {
      let pct;
      const row = el("div", "", { display: "flex", alignItems: "center", gap: px(Style.space(10)), marginInline: px(Style.space(14)), justifySelf: "stretch" }, [
        Text({ text: "󰕾", color: fg, font: { pixelSize: Style.font.heading }, width: 22, horizontalAlignment: Text.AlignHCenter }),
        PanelSlider({ bar: fakeBar, width: `calc(100% - 70px)`, value: root.demoVolume,
          onMoved: (v) => { pct.textContent = Math.round(v * 100) + "%"; },
          onReleased: (v) => { root.demoVolume = v; } }),
        (pct = Text({ text: Math.round(root.demoVolume * 100) + "%", color: fg, font: { pixelSize: Style.font.body }, width: 38, horizontalAlignment: Text.AlignRight })),
      ]);
      const cs = CursorSurface({ width: "fill", outline: true, foreground: fg, hasCursor: root.focusSection === "slider",
        topPadding: Style.spacing.rowPaddingX, bottomPadding: Style.spacing.rowPaddingX, children: row });
      cs.addEventListener("mouseenter", () => setCursor("slider", 0));
      return cs;
    }),
  ]);

  const textFields = sectionCol([
    title("TextField"),
    desc("Single-line input. Inherits Qt Quick Controls TextField, swaps in the kit's focus chrome and selection styling. Toggle `password: true` for masked entry."),
    live("text-field", () => demoBox(innerCol(Style.space(10), [
      TextField({ width: "fill", placeholderText: "Type something (Enter to start editing, Esc to leave)", foreground: fg, accent, font: { pixelSize: Style.font.body }, hasCursor: has("text-field", 0) }),
      TextField({ width: "fill", password: true, placeholderText: "Password", foreground: fg, accent, font: { pixelSize: Style.font.body }, hasCursor: has("text-field", 1) }),
    ]))),
  ]);
  textFields.querySelectorAll(".qs-textfield").forEach((n, i) => n.addEventListener("mouseenter", () => setCursor("text-field", i)));

  const numberField = sectionCol([
    title("NumberField"),
    desc("Labeled spin box for integer settings. Up/down arrows step the value; the field accepts typed input. Pair with `from`/`to`/`stepSize` to constrain range."),
    live("number-field", () => demoBox(NumberField({
      label: "Auto-refresh interval (minutes)", from: 1, to: 1440, value: root.numberDemoValue, foreground: fg, accent,
      hasCursor: has("number-field"), onModified: (v) => { root.numberDemoValue = v; },
      onHovered: (on) => on && setCursor("number-field", 0),
    }), { stretch: false, border: 0.12, leftMargin: Style.space(12) })),
  ]);

  const toggles = live("toggle", () => sectionCol([
    title("Toggle"),
    desc("Title + description + switch. Click anywhere on the row to flip; caller updates `checked` in response. Uses the same normal / hover-cursor / focus tokens as Button and the checked switch track uses selected tokens."),
    Toggle({ width: "fill", label: "Transparent bar", description: "Hide the bar background so the wallpaper shows through.", foreground: fg, accent,
      checked: root.toggleDemoOn, hasCursor: has("toggle", 0), onHovered: (h) => h && setCursor("toggle", 0),
      onClicked: () => { root.toggleDemoOn = !root.toggleDemoOn; root.focusSection = "toggle"; root.selectedIndex = 0; sections.get("toggle")(); } }),
    Toggle({ width: "fill", label: "Square switch (forced)", description: "`rounded: false` overrides the theme auto-detect so the switch reads square even when corners are round. Set `rounded: Style.cornerRadius > 0` (the default) to follow the theme.", foreground: fg, accent, rounded: false,
      checked: root.toggleSquareOn, hasCursor: has("toggle", 1), onHovered: (h) => h && setCursor("toggle", 1),
      onClicked: () => { root.toggleSquareOn = !root.toggleSquareOn; root.focusSection = "toggle"; root.selectedIndex = 1; sections.get("toggle")(); } }),
  ]));

  const toggleSwitch = live("toggle-switch", () => sectionCol([
    title("ToggleSwitch"),
    desc("The bare switch Toggle puts at the end of its row, for places with no room for a labeled row — a panel hero's trailingControl, for instance. Caller owns `checked` and flips it on `toggled()`. Set `busy` while an operation is in flight to swallow further clicks without disturbing hover or tooltips; services that track a desired state optimistically get an instant knob throw because `checked` is already the optimistic value."),
    Row({ spacing: Style.space(24), children: [
      ToggleSwitch({ checked: root.switchDemoOn, foreground: fg, accent, hasCursor: has("toggle-switch", 0), onHovered: (h) => h && setCursor("toggle-switch", 0),
        onToggled: () => { root.switchDemoOn = !root.switchDemoOn; root.focusSection = "toggle-switch"; root.selectedIndex = 0; sections.get("toggle-switch")(); } }),
      ToggleSwitch({ checked: root.switchBusyOn, busy: true, foreground: fg, accent, hasCursor: has("toggle-switch", 1), onHovered: (h) => h && setCursor("toggle-switch", 1) }),
    ] }),
    desc("The second switch is `busy: true` — hover still responds, clicks do not."),
  ]));

  const dropdown = sectionCol([
    title("Dropdown"),
    desc("Themed single-select with a panel-styled popup. Tab to focus the trigger, Enter/Space opens, j/k or arrows walk options, Enter selects. Options can be plain strings or { value, label } objects."),
    live("dropdown", () => demoBox(innerCol(Style.space(6), [Dropdown({
      width: Style.spacing.dropdownWidth, label: "Center anchor", options: ["omarchy.clock", "omarchy.weather", "omarchy.power"],
      value: root.dropdownDemoValue, hasCursor: has("dropdown"), onHovered: (h) => h && setCursor("dropdown", 0),
      onChanged: (v) => { root.dropdownDemoValue = v; },
    })]))),
  ]);

  const searchable = sectionCol([
    title("SearchableDropdown"),
    desc("Dropdown with an embedded filter input. Type to narrow the list, Down to jump from the search to the first match, Enter to select. Use this for long option lists where plain scrolling is friction."),
    live("searchable-dropdown", () => demoBox(innerCol(Style.space(6), [SearchableDropdown({
      width: Style.spacing.searchableDropdownWidth, label: "Add widget", placeholderText: "Search widgets...",
      hasCursor: has("searchable-dropdown"), onHovered: (h) => h && setCursor("searchable-dropdown", 0),
      options: [
        { value: "Clock", label: "Clock", description: "Time + date display" },
        { value: "Weather", label: "Weather", description: "Local conditions and forecast" },
        { value: "omarchy.power", label: "Power", description: "Charge level + power profile" },
        { value: "audio", label: "Audio", description: "Output sink + volume" },
        { value: "network", label: "Network", description: "Wi-Fi + ethernet status" },
        { value: "bluetooth", label: "Bluetooth", description: "Paired and nearby devices" },
        { value: "monitor", label: "Monitor", description: "Brightness + scale" },
        { value: "Media", label: "Media", description: "Now-playing + transport" },
        { value: "Workspaces", label: "Workspaces", description: "Hyprland workspace pills" },
        { value: "system-tray", label: "System tray", description: "StatusNotifierItem icons" },
        { value: "omarchy-menu", label: "Omarchy menu", description: "Launcher / system menu" },
        { value: "power-profiles", label: "Power profiles", description: "Performance / balanced / saver" },
        { value: "hardware", label: "Hardware", description: "CPU, GPU, mem utilization" },
        { value: "notifications", label: "Notifications", description: "Recent notification history" },
      ],
      value: root.searchableDemoValue, onChanged: (v) => { root.searchableDemoValue = v; },
    })]))),
  ]);

  const composedRow = (current, index, kids) => {
    const cs = CursorSurface({ width: "fill", current, foreground: fg, fill: Style.hoverFillFor(fg, accent), hasCursor: has("composed", index),
      topPadding: Style.spacing.md, bottomPadding: Style.spacing.md, children: el("div", "qs-item", { height: "36px", marginInline: px(Style.space(10)), justifySelf: "stretch" }, kids) });
    cs.addEventListener("mouseenter", () => setCursor("composed", index));
    return cs;
  };
  const composed = sectionCol([
    title("Composed example"),
    desc("A miniature wifi-style row built from CursorSurface + PanelActionButton + PanelToolTip. This is what new panel rows should look like — no inline Rectangle/Text/MouseArea reimplementation."),
    live("composed", () => demoBox(innerCol(Style.space(6), [
      PanelSectionHeader({ text: "Wi-Fi networks", foreground: fg }),
      composedRow(true, 0, [
        el("div", "", { display: "flex", alignItems: "center", height: "100%", justifySelf: "stretch" }, [
          Text({ text: "󰖩", color: fg, font: { pixelSize: Style.font.title } }),
          Column({ spacing: Style.space(1), style: { flex: "1 1 0", minWidth: "0", marginLeft: px(Style.space(10)), marginRight: px(Style.space(8)) }, children: [
            Text({ text: "HughesWiFi", color: fg, font: { pixelSize: Style.font.body }, elide: Text.ElideRight, width: "fill" }),
            Text({ text: "Connected", color: fg, font: { pixelSize: Style.font.caption }, elide: Text.ElideRight, width: "fill" }),
          ] }),
          PanelActionButton({ iconText: "󰅙", tooltipText: "Forget network", foreground: fg, hoverColor: urgent }),
        ]),
      ]),
      PanelSeparator({ foreground: fg }),
      composedRow(false, 1, [
        Text({ text: "󰖩", color: darker(fg, 1.4), font: { pixelSize: Style.font.title }, anchors: { verticalCenter: true } }),
        Text({ text: "HughesATT", color: fg, font: { pixelSize: Style.font.body }, anchors: { verticalCenter: true, leftMargin: Style.space(24) } }),
      ]),
    ]))),
  ]);

  const column = Column({ width: "fill", spacing: Style.space(22), children: [
    header,
    PanelSeparator({ foreground: fg }),
    conventions,
    PanelSeparator({ foreground: fg }),
    typography,
    PanelSeparator({ foreground: fg }),
    sectionHeader, separator, cursorSurface, buttons, buttonGroup, actionButtons, tooltip, slider,
    textFields, numberField, toggles, toggleSwitch, dropdown, searchable, composed,
    Item({ width: 1, height: Style.spacing.rowPaddingX }),
  ] });
  return column;
}
