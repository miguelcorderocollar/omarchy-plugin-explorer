// Frame presets for the workbench. `kind`:
//   window — a Hyprland-managed FloatingWindow (app window), width x height
//            is the client area; Hyprland's border is drawn outside it.
//   panel  — a KeyboardPanel card under a bar strip (contentWidth x
//            contentHeight is the whole card, as in the QML).
//   popup  — a bar widget's PopupCard under a bar strip.
//   bare   — just the content at that size, no chrome.
// A round can add its own presets with `frames: [...]` in round.js.
export const FRAMES = [
  { id: "window-940x900", title: "Window 940×900 (Omatinta preview)", kind: "window", width: 940, height: 900 },
  { id: "window-760x850", title: "Window 760×850 (Omatinta default)", kind: "window", width: 760, height: 850 },
  { id: "window-580x520", title: "Window 580×520 (Omatinta minimum)", kind: "window", width: 580, height: 520 },
  { id: "window-720x760", title: "Window 720×760 (dev gallery)", kind: "window", width: 720, height: 760 },
  { id: "window-1100x800", title: "Window 1100×800", kind: "window", width: 1100, height: 800 },
  { id: "panel-280x200", title: "KeyboardPanel 280×200 (default)", kind: "panel", width: 280, height: 200 },
  { id: "panel-360x480", title: "KeyboardPanel 360×480", kind: "panel", width: 360, height: 480 },
  { id: "panel-420x560", title: "KeyboardPanel 420×560", kind: "panel", width: 420, height: 560 },
  { id: "panel-360-auto", title: "KeyboardPanel 360×content", kind: "panel", width: 360, height: 480, autoHeight: true },
  { id: "popup-280x200", title: "PopupCard 280×200 (default)", kind: "popup", width: 280, height: 200 },
  { id: "popup-320-auto", title: "PopupCard 320×content", kind: "popup", width: 320, height: 240, autoHeight: true },
  { id: "bare-auto", title: "Bare (content size)", kind: "bare", width: 600, height: 400, autoHeight: true },
];

// Any `window-<W>x<H>` / `bare-<W>x<H>` id works too (scripts/compare.py
// sizes the frame from the screenshot it compares against).
export function frameById(id, extra = []) {
  const all = [...extra, ...FRAMES];
  const found = all.find((f) => f.id === id);
  if (found) return found;
  const m = /^(window|bare)-(\d+)x(\d+)$/.exec(id || "");
  if (m) return { id, title: `${m[1] === "window" ? "Window" : "Bare"} ${m[2]}×${m[3]}`, kind: m[1], width: Number(m[2]), height: Number(m[3]) };
  return all[0];
}
