import QtQuick
import Quickshell
import qs.Commons
import qs.Commons as Commons

// Text-metrics probe: logs Qt's Text box sizes for the shell font so the HTML
// kit can reproduce line heights and advances. Run by scripts/qml-probe.py.
Scope {
  id: probe
  property var samples: ["M", "MMMMMMMMMM", "Omarchy shell · dev gallery", "Ag", "󰑐", "✓"]
  property var sizes: [8, 9, 10, 11, 12, 13, 14, 16, 18, 20, 24, 28, 32]

  FloatingWindow {
    id: win
    visible: true
    implicitWidth: 400
    implicitHeight: 200
    Item { id: host; anchors.fill: parent }
  }

  Component { id: textComp; Text { font.family: "monospace"; textFormat: Text.PlainText } }

  Timer {
    interval: 1200; running: true
    onTriggered: {
      var out = { resolvedFamily: Style.resolvedFontFamily, cornerRadius: Style.cornerRadius, baseSize: Style.fontBaseSize, rows: [] }
      for (var i = 0; i < probe.sizes.length; i++) {
        for (var b = 0; b < 2; b++) {
          for (var j = 0; j < probe.samples.length; j++) {
            var t = textComp.createObject(host, { text: probe.samples[j] })
            t.font.pixelSize = probe.sizes[i]
            t.font.bold = b === 1
            out.rows.push({ size: probe.sizes[i], bold: b === 1, text: probe.samples[j], w: t.implicitWidth, h: t.implicitHeight, baseline: t.baselineOffset, contentW: t.contentWidth })
            t.destroy()
          }
        }
      }
      console.log("PROBE_JSON " + JSON.stringify(out))
      Qt.quit()
    }
  }
}
