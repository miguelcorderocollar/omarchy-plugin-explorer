# Agent brief

Goal: an HTML "explorer" that renders Omarchy shell plugin UI faithfully, so
UI directions can be mocked up and compared in a browser, then ported to QML
with near-mechanical translation.

Ground truth (read the code, do not guess):
- /usr/share/omarchy/shell/Ui/*.qml          — component kit
- /usr/share/omarchy/shell/Commons/{Color,Style,Border,Util}.qml — tokens
- /usr/share/omarchy/shell/plugins/dev-gallery/GalleryPanel.qml — official component showcase
- /usr/share/omarchy/themes/*/ and ~/.config/omarchy/themes/*/ — colors.toml, shell.toml
- /usr/share/omarchy/default/agents/skills/omarchy-make-plugin — Omarchy's own plugin skill
- ~/dev/linux/omarchy-dev — Omarchy source checkout (fork)

Rules: never kill processes by broad name (see ~/AGENTS.md). Never restart or
replace the live Omarchy shell.
