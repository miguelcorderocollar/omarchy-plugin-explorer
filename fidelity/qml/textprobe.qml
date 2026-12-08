import QtQuick
import Quickshell
import qs.Commons

// Text placement probe: one "HxgÉ" per size at known y, white on black, to
// compare glyph placement against fidelity/textprobe.html.
Scope {
  id: probe
  property var sizes: [8, 9, 10, 11, 12, 13, 14, 15, 16, 18, 20, 24, 28, 32]
  FloatingWindow {
    id: win
    visible: true
    implicitWidth: 200
    implicitHeight: 48 * 14
    Rectangle {
      id: page
      anchors.fill: parent
      color: "black"
      Repeater {
        model: probe.sizes
        Text {
          required property int modelData
          required property int index
          x: 10; y: index * 48
          text: "HxgÉ"
          color: "white"
          font.family: "monospace"
          font.pixelSize: modelData
          textFormat: Text.PlainText
        }
      }
    }
  }
  Timer {
    interval: 1500; running: true
    onTriggered: page.grabToImage(function(r) { r.saveToFile(Quickshell.env("OPE_CAPTURE")); console.log("OPE_CAPTURED"); Qt.quit() })
  }
}
