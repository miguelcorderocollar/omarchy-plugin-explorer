// Theme data the kit reads. A machine's own data (kit/generated/local/,
// written by scripts/gen-tokens.py and scripts/gen-theme-assets.py; gitignored)
// wins over the committed snapshot of Omarchy's system themes
// (kit/generated/themes.js, theme-assets.js; `--portable`). Without a local
// copy the browser logs one 404 per file and uses the snapshot.
async function pick(local, snapshot) {
  try {
    return (await import(local)).default;
  } catch {
    return (await import(snapshot)).default;
  }
}

export const THEMES = await pick("./generated/local/themes.js", "./generated/themes.js");
export const THEME_ASSETS = await pick("./generated/local/theme-assets.js", "./generated/theme-assets.js");
