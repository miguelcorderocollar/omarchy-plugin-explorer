# Omatinta round 3 — states (Studio layout settled)

Second review (Opus 5.5 medium) rulings on the round 2 debate:
- Inline visual theme browser: kept, now ≥3 columns; selected tiles keep ✓; Done/Esc.
- No numbered sections: kept.
- Narrow: single column kept, plus a "N sources · N themes · prompt — Edit recipe" row under the header.
- Prompt: stays in the recipe (variant a won over the bottom composer: a composer invites edit→send→pay loops).

Fixed after review 2:
- Real state model from README: auto-save; batch stops on first failure (rest "Not submitted");
  save can fail (free "Retry save" / "Save remaining"); upscaling stage; edit kept when upscale fails;
  prompt edit = new recipe ("Previous recipe" outputs).
- One paid path per output: failed output points to the footer's "Generate N remaining · $X";
  "New variation · $0.04" carries its price; billing line from reported cost ("no charge reported").
- Clear moved left, disabled when there is nothing to clear, tooltip says what it keeps.
- Estimate in bodySmall foreground; progress and estimate counts agree.
- Batch: theme names as bodySmall headers, rows as Badge + filename, status strip (glyph + word) per cell,
  short rows when a source has no images yet. Hero title uses the Badge too.
- Theme rows: focus = accent bar + "References ›" (no fill, since all rows are targets); × is 24 px and
  disabled while running; palettes get a hairline frame for light themes.
- References pre-picked from theme backgrounds; "no references" is muted, warning only at the limit.
- Failed hero: plain surface, glyph + word + error + labelled source thumbnail (never hue alone —
  Hackerman's urgent is green).

Known mock limitation: status strips sit at the top of cells (anchors.bottom inside CursorSurface).
