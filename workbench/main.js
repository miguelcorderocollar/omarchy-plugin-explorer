// workbench.html: render mockup rounds from mockups/<round>/round.js.
//
// Views (URL-backed, see kit/app.js `urlState`):
//   ?round=<id>&variant=<id>                       one variant
//   ?round=<id>&view=compare&variants=a,b,c         2–4 variants side by side
//   ?round=<id>&view=matrix&variant=a&themes=x,y,z  one variant across themes
// plus the shared knobs (theme, radius, base, user, motion) and
// frame=<preset id, or window-WxH / bare-WxH> / zoom=<percent>.
//
// A round with `flow: ["c", "a", …]` gets Prev / Next (and ←/→) in the single
// view to walk its variants in that order.
//
// `capture=1` drops the explorer chrome (neutral backdrop; `capture=key` =
// magenta, for fidelity.py). In captures, compare and matrix views keep a
// title strip per frame: labels=0 hides it, labels=1 shows it in single view
// too, labels=notes adds the variant notes.
//
// `spec=1` (single view) writes the rendered tree as JSON into
// <script id="ope-spec"> for scripts/spec.py. Alt+hover (or the Inspect
// toggle, inspect=1) outlines any kit node and shows its QML type, props and
// geometry; Alt+click copies that description.
import ROUNDS from "../mockups/index.js";
import { THEMES, hyprlandOf, readKnobs, writeKnobs, tokensFor, themed, toolbar, urlState, writeUrlState, reseedUrlState } from "../kit/app.js";
import { Live, Style, Color } from "../kit/core.js";
import { FloatingWindow, KeyboardPanel, PopupCard, Bar, barObject } from "../kit/surfaces.js";
import { specTree, outline, describe, chain, line } from "../kit/inspect.js";
import { FRAMES, frameById } from "./frames.js";

const app = document.getElementById("app");
const DEFAULT_MATRIX = ["tokyo-night", "catppuccin-latte", "gruvbox", "rose-pine", "hackerman", "nord"];
const BUNDLE = !!globalThis.OPE_BUNDLE;

function params() {
  const q = urlState();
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
    spec: q.get("spec") === "1",
    inspect: q.get("inspect") === "1",
  };
}

function setParams(patch) {
  const q = urlState();
  for (const [k, v] of Object.entries(patch)) {
    if (v === "" || v === null || v === undefined || (Array.isArray(v) && !v.length)) q.delete(k);
    else q.set(k, Array.isArray(v) ? v.join(",") : String(v));
  }
  writeUrlState(q);
}

// One framed render of a variant under one theme. The variant's root node is
// marked `data-ope-root`; its parent (the frame's client area) is the QML
// coordinate origin for the inspector and spec.
function framed(round, variant, frame, knobs, themeId) {
  const tokens = tokensFor(knobs, themeId);
  const stateKey = `${round.id}/${variant.id}/${themeId}`;
  const init = { ...(round.state || {}), ...(variant.state || {}) };
  return themed(tokens, () => {
    const content = Live(init, (state, set) => {
      const n = variant.render({ state, set, frame, Color, Style });
      if (n instanceof Element) n.dataset.opeRoot = "1";
      return n;
    }, stateKey);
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

// The variants a round's flow walks, in order (ids that exist).
const flowOf = (round) => (round.flow || []).filter((id) => round.variants.some((v) => v.id === id));
// Single view with no variant chosen opens on the flow's first step.
const startVariant = (round) => flowOf(round)[0] || round.variants[0].id;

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
  const button = (text, title, onClick, disabled = false) => {
    const b = document.createElement("button");
    b.type = "button"; b.textContent = text; b.title = title; b.disabled = disabled; b.onclick = onClick;
    nodes.push(b);
    return b;
  };
  const sep = () => { const d = document.createElement("span"); d.className = "ope-sep"; nodes.push(d); };
  sep();
  sel("Round", ROUNDS.map((r) => [r.id, r.title || r.id]), round.id, (v) => { setParams({ round: v, variant: "", variants: [] }); rerender(); });
  sel("View", [["single", "Single"], ["compare", "Compare"], ["matrix", "Theme matrix"]], prm.view, (v) => { setParams({ view: v }); rerender(); });
  const ids = round.variants.map((v) => [v.id, v.title || v.id]);
  if (prm.view === "compare") sel("Variants", ids, prm.variants.length ? prm.variants : round.variants.slice(0, 4).map((v) => v.id), (v) => { setParams({ variants: v.slice(0, 4) }); rerender(); }, true);
  else sel("Variant", ids, prm.variant || startVariant(round), (v) => { setParams({ variant: v }); rerender(); });
  const flow = flowOf(round);
  if (flow.length && prm.view === "single") {
    const at = flow.indexOf(prm.variant || startVariant(round));
    const go = (d) => { setParams({ variant: flow[Math.max(0, Math.min(flow.length - 1, (at < 0 ? 0 : at + d)))] }); rerender(); };
    button("◀", "Previous step (←)", () => go(-1), at <= 0);
    const step = document.createElement("span");
    step.className = "ope-flow-step";
    step.textContent = at < 0 ? `Flow ${flow.length} steps` : `Step ${at + 1}/${flow.length}`;
    nodes.push(step);
    button("▶", "Next step (→)", () => go(1), at >= flow.length - 1);
  }
  if (prm.view === "matrix") sel("Themes", THEMES.themes.map((t) => [t.id, t.title]), prm.themes.length ? prm.themes : DEFAULT_MATRIX, (v) => { setParams({ themes: v }); rerender(); }, true);
  const frameOptions = FRAMES.map((f) => [f.id, f.title]);
  const frameId = prm.frame || round.frame || FRAMES[0].id;
  if (!frameOptions.some(([id]) => id === frameId)) frameOptions.unshift([frameId, frameId]);
  sel("Frame", frameOptions, frameId, (v) => { setParams({ frame: v }); rerender(); });
  sel("Zoom", [["50", "50%"], ["75", "75%"], ["100", "100%"], ["125", "125%"], ["150", "150%"], ["200", "200%"]], String(prm.zoom), (v) => { setParams({ zoom: v }); rerender(); });
  const insp = document.createElement("label");
  const box = document.createElement("input");
  box.type = "checkbox"; box.checked = prm.inspect;
  box.onchange = () => { setParams({ inspect: box.checked ? "1" : "" }); inspector.sticky = box.checked; inspector.hide(); };
  insp.title = "Show the QML type, props and geometry of the node under the pointer (or hold Alt)";
  insp.append("Inspect", box);
  nodes.push(insp);
  if (!BUNDLE) {
    const gal = document.createElement("a");
    const q = urlState();
    for (const k of ["round", "view", "variant", "variants", "themes", "frame", "zoom", "inspect"]) q.delete(k);
    gal.href = "gallery.html" + (q.toString() ? "?" + q : "");
    gal.textContent = "Gallery";
    nodes.push(gal);
  }
  return nodes;
}

// ---------------------------------------------------------------- inspector

const esc = (s) => String(s).replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" })[c]);

const inspector = {
  sticky: false,
  box: null, info: null, target: null,
  ensure() {
    if (this.box) return;
    this.box = document.createElement("div");
    this.box.className = "ope-inspect-box";
    this.info = document.createElement("div");
    this.info.className = "ope-inspect-info";
    document.body.append(this.box, this.info);
  },
  hide() {
    if (this.box) this.box.style.display = this.info.style.display = "none";
    this.target = null;
  },
  originOf(node) {
    const root = node.closest("[data-ope-root]");
    return root ? root.parentElement : node.closest(".ope-cell") || document.body;
  },
  text(node) {
    const origin = this.originOf(node);
    const d = describe(node, origin);
    const crumbs = chain(node, origin).map((n) => n.dataset.qmlType).join(" › ");
    return { d, crumbs, copy: `${crumbs}\n${line(d)}` };
  },
  show(node, x, y) {
    this.ensure();
    this.target = node;
    const r = node.getBoundingClientRect();
    Object.assign(this.box.style, { display: "block", left: `${r.left}px`, top: `${r.top}px`, width: `${r.width}px`, height: `${r.height}px` });
    const { d, crumbs } = this.text(node);
    const rows = Object.entries(d.props)
      .filter(([k]) => k !== "width" && k !== "height")
      .map(([k, v]) => `<div><b>${esc(k)}</b> ${esc(v === true ? "true" : v)}</div>`).join("");
    const declared = d.props.width !== undefined || d.props.height !== undefined
      ? ` <span>(width ${esc(d.props.width ?? "–")}, height ${esc(d.props.height ?? "–")})</span>` : "";
    this.info.innerHTML = `<div class="ope-inspect-crumbs">${esc(crumbs)}</div>`
      + `<div class="ope-inspect-type">${esc(d.type)}${d.bases.length ? ` <span>(${esc(d.bases.join(" › "))})</span>` : ""}</div>`
      + `<div><b>geometry</b> ${d.w}×${d.h} @ ${d.x}, ${d.y}${declared}</div>`
      + (d.text ? `<div><b>text</b> ${esc(JSON.stringify(d.text))}</div>` : "") + rows
      + `<div class="ope-inspect-hint">Alt+click copies</div>`;
    this.info.style.display = "block";
    const iw = this.info.offsetWidth, ih = this.info.offsetHeight;
    this.info.style.left = `${Math.max(8, Math.min(x + 14, innerWidth - iw - 8))}px`;
    this.info.style.top = `${y + 18 + ih > innerHeight ? Math.max(8, y - ih - 12) : y + 18}px`;
  },
};

document.addEventListener("mousemove", (e) => {
  if (!(e.altKey || inspector.sticky)) { if (inspector.target) inspector.hide(); return; }
  const node = e.target instanceof Element ? e.target.closest("[data-qml-type]") : null;
  if (!node || !node.closest(".ope-stage")) { inspector.hide(); return; }
  inspector.show(node, e.clientX, e.clientY);
}, { passive: true });
document.addEventListener("keyup", (e) => { if (e.key === "Alt" && !inspector.sticky) inspector.hide(); });
document.addEventListener("click", (e) => {
  if (!e.altKey || !inspector.target) return;
  e.preventDefault(); e.stopPropagation();
  const { copy } = inspector.text(inspector.target);
  try { navigator.clipboard?.writeText(copy)?.catch(() => {}); } catch { /* no clipboard in a sandbox */ }
  console.log(copy);
  inspector.info.querySelector(".ope-inspect-hint").textContent = "copied (also in the console)";
}, true);

// ---------------------------------------------------------------- page

let current = { round: null, prm: null };

async function render(knobs) {
  writeKnobs(knobs);
  const prm = params();
  inspector.sticky = prm.inspect;
  const entry = ROUNDS.find((r) => r.id === prm.round) || ROUNDS[0];
  if (!entry) { app.textContent = "No rounds in mockups/index.js"; return; }
  const round = { id: entry.id, ...(await entry.load()).default };
  current = { round, prm };
  const frame = { ...frameById(prm.frame || round.frame, round.frames) };
  if (!prm.decor) frame.decorated = false;
  const rerender = () => render(readKnobs());
  app.replaceChildren();
  inspector.hide();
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
    const v = byId(prm.variant || startVariant(round)) || round.variants[0];
    const flow = flowOf(round);
    const at = flow.indexOf(v.id);
    const title = at >= 0 ? `${at + 1}/${flow.length} · ${v.title || v.id}` : v.title || v.id;
    stage.appendChild(cell(title, framed(round, v, frame, knobs, knobs.theme), v.notes));
  }
  app.appendChild(stage);
  if (prm.spec) writeSpec(stage, round, prm, frame, knobs);
  else if (knobs.capture) document.body.dataset.ready = "1";
}

// spec=1: dump the first frame's tree once layout (Measured, images) settles.
function writeSpec(stage, round, prm, frame, knobs) {
  // Two frames, or 100ms where frames don't run (headless --dump-dom).
  const settle = () => new Promise((r) => { requestAnimationFrame(() => requestAnimationFrame(r)); setTimeout(r, 100); });
  settle().then(() => new Promise((r) => setTimeout(r, 300))).then(settle).then(() => {
    document.getElementById("ope-spec")?.remove();
    const root = stage.querySelector("[data-ope-root]");
    const variant = round.variants.find((v) => v.id === (prm.variant || startVariant(round))) || round.variants[0];
    const tree = root ? specTree(root) : null;
    const spec = {
      query: urlState().toString(),
      round: round.id, variant: variant.id, title: variant.title || variant.id,
      theme: knobs.theme, radius: knobs.radius ?? "theme", hyprland: hyprlandOf(knobs.theme),
      frame: { id: frame.id, kind: frame.kind, width: frame.width, height: frame.height, decorated: frame.decorated !== false },
      origin: "x/y are px from the frame's client area (the QML root item), at zoom 1",
      tree, outline: tree ? outline(tree) : "",
    };
    const s = document.createElement("script");
    s.type = "application/json"; s.id = "ope-spec";
    s.textContent = JSON.stringify(spec).replace(/</g, "\\u003c");
    document.body.appendChild(s);
    document.body.dataset.ready = "1";
  }).catch((err) => {
    const s = document.createElement("script");
    s.type = "application/json"; s.id = "ope-spec";
    s.textContent = JSON.stringify({ error: String(err && err.stack || err) }).replace(/</g, "\\u003c");
    document.body.appendChild(s);
    document.body.dataset.ready = "1";
  });
}

// Flow: ← / → step through the round's flow (single view, not while typing).
document.addEventListener("keydown", (e) => {
  if (e.altKey || e.ctrlKey || e.metaKey || e.shiftKey || (e.key !== "ArrowLeft" && e.key !== "ArrowRight")) return;
  if (e.target instanceof Element && e.target.closest("input, textarea, select, [contenteditable]")) return;
  const { round, prm } = current;
  if (!round || prm.view !== "single") return;
  const flow = flowOf(round);
  if (!flow.length) return;
  const at = flow.indexOf(prm.variant || startVariant(round));
  const next = at < 0 ? flow[0] : flow[Math.max(0, Math.min(flow.length - 1, at + (e.key === "ArrowRight" ? 1 : -1)))];
  if (next === (prm.variant || startVariant(round))) return;
  e.preventDefault();
  setParams({ variant: next });
  render(readKnobs());
});

// Named views in a bundle (#r3-a): follow hash changes.
window.addEventListener("hashchange", () => { reseedUrlState(); render(readKnobs()); });

// Load the shell font before measuring text (bundles ship it via @font-face).
async function fontsReady() {
  const fam = THEMES.machine?.fontFamily || "JetBrainsMono Nerd Font";
  try { await Promise.all([document.fonts.load(`12px "${fam}"`), document.fonts.load(`bold 12px "${fam}"`)]); } catch { /* fall back */ }
  await document.fonts.ready;
}
fontsReady().then(() => render(readKnobs()));
