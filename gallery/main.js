// gallery.html: the dev-gallery window (720 x 760, ScrollView margins 18)
// under the chosen theme and knobs. `?capture=1` renders the full content
// height with no explorer chrome, for scripts/fidelity.py.
import { readKnobs, writeKnobs, tokensFor, themed, toolbar } from "../kit/app.js";
import { Style, ScrollView, renderWith } from "../kit/core.js";
import { GalleryPanel } from "./gallery.js";

const app = document.getElementById("app");

function render(knobs) {
  writeKnobs(knobs);
  app.replaceChildren();
  document.body.classList.toggle("ope-capture", knobs.capture);
  document.body.classList.toggle("ope-capture-key", !!knobs.captureKey);
  if (!knobs.capture) app.appendChild(toolbar(knobs, render));
  const tokens = tokensFor(knobs);
  const win = themed(tokens, () => {
    const m = Style.space(18);
    const scroll = ScrollView({ children: GalleryPanel() });
    scroll.style.position = "absolute";
    scroll.style.inset = `${m}px`;
    return scroll;
  }, { className: "ope-window ope-gallery-window" + (knobs.capture ? " qs-capture" : "") });
  const holder = document.createElement("main");
  holder.className = "ope-stage";
  holder.appendChild(win);
  app.appendChild(holder);
  if (knobs.capture) {
    // Grow the window to its content, as the QML harness does.
    const m = tokens.Style.space(18);
    const content = win.querySelector(".qs-scrollview-content");
    win.style.height = `${content.scrollHeight + 2 * m}px`;
    document.body.dataset.ready = "1";
  }
}

document.fonts.ready.then(() => render(readKnobs()));
