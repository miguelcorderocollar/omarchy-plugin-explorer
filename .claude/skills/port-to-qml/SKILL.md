---
name: port-to-qml
description: Translate a chosen mockup variant (mockups/<round>/round.js) into QML for an Omarchy plugin or app such as Omatinta, using qs.Ui and qs.Commons. Use when a design direction is picked and needs to become real QML.
---

# Port a variant to QML

1. Read the variant's `render` and its `notes`. Keep `docs/qml-mapping.md` open: it maps every kit call to its QML type, props and imports.
2. Translate top-down, one call to one QML element:
   - `RowLayout({ spacing, children })` becomes `RowLayout { spacing: …; … }`.
   - `Layout: { fillWidth: true }` becomes `Layout.fillWidth: true`.
   - `font: { pixelSize }` becomes `font.pixelSize`.
   - `on<Signal>` handlers stay `on<Signal>`.
   - Tokens map one to one: `Color.menu.text`, `Style.space(n)`, `Style.spacing.*`, `Style.font.*`.
3. Translating state:
   - Variant `state` becomes QML properties.
   - `set({...})` becomes property assignments.
   - `Live` islands become bindings.
   - Drop every `kit*` prop (`kitHover`, `kitPopupOpen`, …). They are explorer-only previews of hover, focus and popup states.
4. Pieces listed under "Not in the kit" need custom QML.
   - Reuse the target app's existing component when it has one, e.g. Omatinta's `PromptInput`.
   - Text from files, the network or the user gets `textFormat: Text.PlainText`.
5. Motion: use `Style.duration(ms)` and ease-out curves (see the omarchy-make-plugin skill). The HTML only approximates motion.
6. Verify the real thing:
   - Plugins: `omarchy agent look plugin <dir>`.
   - Apps: the app's offscreen test or its own screenshot tooling.
   - Compare against `workbench.html?round=<id>&variant=<v>&decor=0` at the same theme and frame.
   - Never restart or reload the live shell to test.
