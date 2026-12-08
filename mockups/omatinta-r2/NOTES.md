# Omatinta round 2 — Studio polish (spec after review debate)

## Accepted from review
- P1 footer is a state machine: status line (LoadingPixels · "2 of 6 · Tokyo Night ← glaze_2" | error in Color.urgent) above
  [summary/est] … [Clear] [Generate 3 remaining | Stop]. Estimate labelled "est. $0.12 · model"; reported cost only per output (󰋽).
  ConfirmDialog above threshold (>10 outputs or >$1).
- P2 batch grouped by source: per source a row = small source thumb + theme cells; captions "1 → Ethereal".
  Planned cells use menu tokens + PaletteStrip, no ▶. Status: ✓ saved, ! failed (urgent), stopped, spinner running.
- P3 restore: Saved to X ✓, New variation (billed tooltip), Save remaining (n), folder, cost, enlarge; per-output error line;
  × on source tiles; paste-path TextField reachable from the Add tile; swatch copy (palette strip squares are buttons).
- refs counter uses model limit (4), not 13.
- P5 hero capped (~45% of pane height); empty state = muted hero placeholder, no batch section.
- P7 tab order documented: sources → themes → ref focus → refs → prompt → batch → result actions → footer.
- Labels: "SHARED PROMPT", "REFERENCES · ETHEREAL", hint when a theme has no refs.

## Where I disagree (debate)
- P4 (hide non-selected themes behind SearchableDropdown): rejects the one thing users liked — seeing themes as
  wallpaper+palette. Counter: selected themes as rows; "Add theme" expands an inline browser (FilterInput + 2-col grid of
  wallpaper tiles with name + palette) that collapses after picking. Column stays short; browsing stays visual.
- P8 numbered sections: adds noise; order already top-to-bottom. Skip numbers.
- P6 tabs "Recipe | Results" hide the output. Counter: below ~820px, single column, result-first once a result exists,
  inputs-first before the first run (B's ordering).
- Open question: prompt as a bottom composer next to Generate (mine) vs. in the left column (A). Mock both in r2.

## Round 2 variants (as built: narrow is a window-width binding on a, not a separate variant)
a. Mid-batch with failure, 940×900 (6 outputs: 2 saved, 1 failed, 1 running, 2 planned) — prompt in left column.
b. Same state, prompt as bottom composer.
c. First run / empty with the inline theme browser open (25 themes, filter).
d. Narrow 580×520 mid-batch, single column.
