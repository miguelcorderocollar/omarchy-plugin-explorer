import QtQuick
import Quickshell
import qs.Commons
import qs.Commons as Commons
import "plugins/dev-gallery" as Dev

// Fidelity harness: renders Omarchy's real dev-gallery (GalleryPanel.qml,
// copied unmodified) inside an isolated, offscreen Quickshell profile and
// saves it with grabToImage. Driven by scripts/fidelity.py; never run against
// the live shell.
//
// Env: OPE_CAPTURE (png path), OPE_WIDTH, OPE_HEIGHT, OPE_SECTION (optional
// gallery section to put the cursor on), OPE_METRICS=1 to log item geometry.
Scope {
  id: harness
  property var win: null
  property bool captured: false

  Dev.GalleryPanel { id: gallery }

  function findWindow() {
    for (var i = 0; i < gallery.data.length; i++) {
      var child = gallery.data[i]
      if (child && child.title !== undefined && String(child.title).indexOf("dev gallery") >= 0) return child
    }
    return null
  }

  // Window color is a clear color, not an item; paint it under the content
  // so the grab carries the real background.
  Component {
    id: backdrop
    Rectangle { anchors.fill: parent; z: -1000 }
  }

  Component.onCompleted: {
    win = findWindow()
    if (!win) { console.error("OPE_NO_WINDOW"); Qt.quit(); return }
    win.implicitWidth = Number(Quickshell.env("OPE_WIDTH")) || 720
    win.implicitHeight = Number(Quickshell.env("OPE_HEIGHT")) || 760
    gallery.open(Quickshell.env("OPE_SECTION") ? JSON.stringify({ section: Quickshell.env("OPE_SECTION") }) : "{}")
  }

  function dumpTree(item, depth, out) {
    if (!item || depth > 40) return
    var p = item.mapToItem(win.contentItem, 0, 0)
    var name = String(item).split("(")[0]
    if (item.visible && item.width > 0 && item.height > 0)
      out.push([depth, name, Math.round(p.x * 100) / 100, Math.round(p.y * 100) / 100, Math.round(item.width * 100) / 100, Math.round(item.height * 100) / 100, item.text !== undefined ? String(item.text).slice(0, 40) : ""].join("\t"))
    var kids = item.children || []
    for (var i = 0; i < kids.length; i++) dumpTree(kids[i], depth + 1, out)
  }

  function contentHeight(item) {
    if (!item || item.contentHeight === undefined) {
      var kids = item ? item.children : []
      for (var i = 0; i < kids.length; i++) { var h = contentHeight(kids[i]); if (h > 0) return h }
      return 0
    }
    return item.contentHeight
  }

  Timer {
    // Let Style's hyprctl/fc-match processes land and layout settle.
    interval: 1500
    running: true
    onTriggered: {
      // The window's contentItem belongs to Quickshell's proxy and has no QML
      // engine, so grab the gallery's own root item (its first child).
      var target = harness.win.contentItem.children[0]
      var bg = backdrop.createObject(target, { color: harness.win.color })
      console.log("OPE_TOKENS " + JSON.stringify({
        cornerRadius: Style.cornerRadius, baseSize: Style.fontBaseSize,
        resolvedFamily: Style.resolvedFontFamily, background: String(harness.win.color),
        controlHeight: Style.spacing.controlHeight,
        contentHeight: harness.contentHeight(target),
        windowHeight: Math.ceil(harness.contentHeight(target) + 2 * Style.space(18))
      }))
      if (Quickshell.env("OPE_METRICS") === "1") {
        var out = []
        harness.dumpTree(harness.win.contentItem, 0, out)
        console.log("OPE_TREE_BEGIN\n" + out.join("\n") + "\nOPE_TREE_END")
      }
      // Grow the window to the content (plus the ScrollView margins) so the
      // capture holds the whole gallery, then grab once layout settles.
      var needed = Math.ceil(harness.contentHeight(target) + 2 * Style.space(18))
      if (Quickshell.env("OPE_FIT") !== "0" && needed > harness.win.height) {
        harness.win.implicitHeight = needed
        grabTimer.target = target
        grabTimer.start()
        return
      }
      harness.grab(target)
    }
  }

  Timer {
    id: grabTimer
    property var target: null
    interval: 600
    onTriggered: harness.grab(target)
  }

  function grab(target) {
    {
      var path = Quickshell.env("OPE_CAPTURE")
      target.grabToImage(function(result) {
        if (!result.saveToFile(path)) console.error("OPE_CAPTURE_FAILED " + path)
        else console.log("OPE_CAPTURED " + path)
        Qt.quit()
      })
    }
  }
}
