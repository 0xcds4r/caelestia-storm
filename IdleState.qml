import QtQuick
import Quickshell
import Quickshell.Io
import Caelestia.State

// Local patch: keep the keep-awake state in a file so it survives shell restarts
// (RuntimeState lives in $XDG_RUNTIME_DIR and is lost on reboot).
Item {
    id: root

    readonly property string dir: (Quickshell.env("XDG_STATE_HOME") || (Quickshell.env("HOME") + "/.local/state")) + "/caelestia"

    FileView {
        id: stateFile

        path: root.dir + "/idle-inhibited"

        onLoaded: {
            if (text().trim() === "true")
                RuntimeState.inhibitIdle = true;
        }
    }

    Connections {
        function onInhibitIdleChanged(): void {
            writer.command = ["sh", "-c", `mkdir -p "${root.dir}" && printf '%s' '${RuntimeState.inhibitIdle}' > "${root.dir}/idle-inhibited"`];
            writer.running = true;
        }

        target: RuntimeState
    }

    Process {
        id: writer
    }
}
