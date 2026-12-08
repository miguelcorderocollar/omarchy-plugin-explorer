// workbench.html: render mockup rounds from mockups/<round>/round.js.
//
// Views (URL-backed):
//   ?round=<id>&variant=<id>                       one variant
//   ?round=<id>&view=compare&variants=a,b,c         2–4 variants side by side
//   ?round=<id>&view=matrix&variant=a&themes=x,y,z  one variant across themes
// plus the shared knobs (theme, radius, base, user, motion) and
// frame=<preset id> / zoom=<percent>. `capture=1` drops the explorer chrome
// (neutral backdrop; `capture=key` = magenta, for fidelity.py). In captures,
// compare and matrix views keep a title strip per frame: labels=0 hides it,
// labels=1 shows it in single view too, labels=notes adds the variant notes.
import ROUNDS from "../mockups/index.js";
import { THEMES, readKnobs, writeKnobs, tokensFor, themed, toolbar } from "../kit/app.js";
import { Live, Style, Color, renderWith } from "../kit/core.js";
import { FloatingWindow, KeyboardPanel, PopupCard, Bar, barObject } from "../kit/surfaces.js";
import { FRAMES, frameById } from "./frames.js";

const app = document.getElementById("app");
const DEFAULT_MATRIX = ["tokyo-night", "catppuccin-latte", "gruvbox", "rose-pine", "hackerman", "nord"];

function params() {
  const q = new URLSearchParams(location.search);
  return {
    round: q.get("round") || ROUNDS[0]?.id,
    view: q.get("view") || "single",
    variant: q.get("variant") || "",
    variants: (q.get("variants") || "").split(",").filter(Boolean),
    themes: (q.get("themes") || "").split(",").filter(Boolean),
    frame: q.get("frame") || "",
    zoom: ((z) => (z > 0 && z <= 4 ? z * 100 : z || 100))(Number(q.get("zoom"))),
    // decor=0: window frames without the Hyprland border (bare client area).
    decor: q.get("decor") !== "0",
    labels: q.get("labels") || "",
  };
}

function setParams(patch) {
  const q = new URLSearchParams(location.search);
  for (const [k, v] of Object.entries(patch)) {
    if (v === "" || v === null || v === undefined || (Array.isArray(v) && !v.length)) q.delete(k);
    else q.set(k, Array.isArray(v) ? v.join(",") : String(v));
  }
  history.replaceState(null, "", "?" + q.toString());
}

// One framed render of a variant under one theme.
function framed(round, variant, frame, knobs, themeId) {
  const tokens = tokensFor(knobs, themeId);
  const stateKey = `${round.id}/${variant.id}/${themeId}`;
  const init = { ...(round.state || {}), ...(variant.state || {}) };
  return themed(tokens, () => {
    const content = Live(init, (state, set) => variant.render({ state, set, frame, Color, Style }), stateKey);
    return wrapFrame(frame, content, variant);
  }, { className: "ope-frame", background: false });
}

// Frame kinds: window (Hyprland-managed FloatingWindow), panel (a bar strip
// over a screen with a KeyboardPanel card below the bar), popup (PopupCard),
// bare (the content alone at the preset size).
function wrapFrame(frame, content, variant) {
  const w = frame.width, h = frame.height;
  if (frame.kind === "window") return FloatingWindow({ width: w, height: h, color: variant.windowColor ? variant.windowColor() : Color.menu.background, decorated: frame.decorated !== false }, content);
  if (frame.kind === "panel" || frame.kind === "popup") {
    const bar = barObject();
    const screen = document.createElement("div");
    screen.className = "ope-screen";
    Object.assign(screen.style, { width: `${frame.screenWidth || w + 160}px`, height: `${(frame.screenHeight || h + 120)}px` });
    screen.appendChild(Bar({ bar, right: variant.barWidgets ? variant.barWidgets({ bar }) : [] }));
    const gap = Style.gapsOut;
    const Card = frame.kind === "panel" ? KeyboardPanel : PopupCard;
    const cardNode = Card({ contentWidth: w, contentHeight: frame.autoHeight ? "auto" : h }, content);
    Object.assign(cardNode.style, { position: "absolute", top: `${bar.barSize + gap}px`, right: `${gap + 40}px` });
    screen.appendChild(cardNode);
    return screen;
  }
  const bare = document.createElement("div");
  bare.className = "qs-item";
  Object.assign(bare.style, { width: `${w}px`, height: frame.autoHeight ? "auto" : `${h}px`, background: "transparent" });
  bare.appendChild(content);
  return bare;
}

function label(text) {
  const p = document.createElement("p");
  p.className = "ope-caption";
  p.textContent = text;
  return p;
}

function controls(round, prm, knobs, rerender) {
  const nodes = [];
  const sel = (title, options, value, onChange, multiple = false) => {
    const l = document.createElement("label");
    const s = document.createElement("select");
    if (multiple) { s.multiple = true; s.size = Math.min(6, options.length); }
    for (const [v, t] of options) s.appendChild(new Option(t, v));
    if (multiple) [...s.options].forEach((o) => (o.selected = value.includes(o.value)));
    else s.value = value;
    s.onchange = () => onChange(multiple ? [...s.selectedOptions].map((o) => o.value) : s.value);
    l.append(title, s);
    nodes.push(l);
    return s;
  };
  const sep = () => { const d = document.createElement("span"); d.className = "ope-sep"; nodes.push(d); };
  sep();
  sel("Round", ROUNDS.map((r) => [r.id, r.title || r.id]), round.id, (v) => { setParams({ round: v, variant: "", variants: [] }); rerender(); });
  sel("View", [["single", "Single"], ["compare", "Compare"], ["matrix", "Theme matrix"]], prm.view, (v) => { setParams({ view: v }); rerender(); });
  const ids = round.variants.map((v) => [v.id, v.title || v.id]);
  if (prm.view === "compare") sel("Variants", ids, prm.variants.length ? prm.variants : round.variants.slice(0, 4).map((v) => v.id), (v) => { setParams({ variants: v.slice(0, 4) }); rerender(); }, true);
  else sel("Variant", ids, prm.variant || round.variants[0].id, (v) => { setParams({ variant: v }); rerender(); });
  if (prm.view === "matrix") sel("Themes", THEMES.themes.map((t) => [t.id, t.title]), prm.themes.length ? prm.themes : DEFAULT_MATRIX, (v) => { setParams({ themes: v }); rerender(); }, true);
  sel("Frame", FRAMES.map((f) => [f.id, f.title]), prm.frame || round.frame || FRAMES[0].id, (v) => { setParams({ frame: v }); rerender(); });
  sel("Zoom", [["50", "50%"], ["75", "75%"], ["100", "100%"], ["125", "125%"], ["150", "150%"], ["200", "200%"]], String(prm.zoom), (v) => { setParams({ zoom: v }); rerender(); });
  const gal = document.createElement("a");
  gal.href = "gallery.html" + location.search.replace(/([?&])(round|view|variant|variants|themes|frame|zoom)=[^&]*/g, "$1");
  gal.textContent = "Gallery";
  nodes.push(gal);
  return nodes;
}

async function render(knobs) {
  writeKnobs(knobs);
  const prm = params();
  const entry = ROUNDS.find((r) => r.id === prm.round) || ROUNDS[0];
  if (!entry) { app.textContent = "No rounds in mockups/index.js"; return; }
  const round = { id: entry.id, ...(await entry.load()).default };
  const frame = { ...frameById(prm.frame || round.frame, round.frames) };
  if (!prm.decor) frame.decorated = false;
  const rerender = () => render(readKnobs());
  app.replaceChildren();
  document.body.classList.toggle("ope-capture", knobs.capture);
  document.body.classList.toggle("ope-capture-key", !!knobs.captureKey);
  if (!knobs.capture) {
    app.appendChild(toolbar(knobs, render, controls(round, prm, knobs, rerender)));
    if (round.description) {
      const d = document.createElement("div");
      d.className = "ope-round-notes";
      d.textContent = round.description;
      app.appendChild(d);
    }
  }
  const stage = document.createElement("main");
  stage.className = "ope-stage ope-" + prm.view;
  stage.style.zoom = String(prm.zoom / 100);
  const byId = (id) => round.variants.find((v) => v.id === id);
  const showTitle = !knobs.capture || (prm.labels ? prm.labels !== "0" : prm.view !== "single");
  const showNotes = !knobs.capture || prm.labels === "notes";
  const cell = (title, node, notes) => {
    const c = document.createElement("section");
    c.className = "ope-cell";
    if (showTitle) { const t = label(title); t.classList.add("ope-title"); c.appendChild(t); }
    if (notes && showNotes && knobs.capture) { const n = label(notes); n.classList.add("ope-notes", "ope-notes-top"); c.appendChild(n); }
    c.appendChild(node);
    if (notes && showNotes && !knobs.capture) { const n = label(notes); n.classList.add("ope-notes"); c.appendChild(n); }
    return c;
  };
  if (prm.view === "compare") {
    const ids = (prm.variants.length ? prm.variants : round.variants.slice(0, 4).map((v) => v.id)).slice(0, 4);
    for (const id of ids) { const v = byId(id); if (v) stage.appendChild(cell(v.title || v.id, framed(round, v, frame, knobs, knobs.theme), v.notes)); }
  } else if (prm.view === "matrix") {
    const v = byId(prm.variant) || round.variants[0];
    for (const t of prm.themes.length ? prm.themes : DEFAULT_MATRIX) {
      const th = THEMES.themes.find((x) => x.id === t);
      if (th) stage.appendChild(cell(`${v.title || v.id} · ${th.title}`, framed(round, v, frame, knobs, t)));
    }
  } else {
    const v = byId(prm.variant) || round.variants[0];
    stage.appendChild(cell(v.title || v.id, framed(round, v, frame, knobs, knobs.theme), v.notes));
  }
  app.appendChild(stage);
  if (knobs.capture) document.body.dataset.ready = "1";
}

document.fonts.ready.then(() => render(readKnobs()));
