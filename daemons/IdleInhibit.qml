import QtQuick
import Quickshell
import Quickshell.Io
import Quickshell.Wayland
import Caelestia.State

Scope {
    id: root

    Connections {
        function onInhibitIdleChanged(): void {
            if (RuntimeState.inhibitIdle)
                RuntimeState.inhibitingIdleSince = new Date().getTime();
        }

        target: RuntimeState
    }

    IdleInhibitor {
        enabled: RuntimeState.inhibitIdle
        window: PanelWindow {
            implicitWidth: 0
            implicitHeight: 0
            color: "transparent"
            mask: Region {}
        }
    }

    // Local patch: hypridle only honors logind's idle block, not the Wayland inhibitor above.
    // --what=idle stops lock/DPMS/suspend on idle without blocking explicit suspend or the
    // critical-battery hibernate.
    Process {
        running: RuntimeState.inhibitIdle
        command: ["setpriv", "--pdeathsig", "SIGTERM", "--", "systemd-inhibit", "--what=idle", "--who=caelestia", "--why=Keep awake", "--mode=block", "setpriv", "--pdeathsig", "SIGTERM", "--", "sleep", "infinity"]
    }

    IpcHandler {
        function isEnabled(): bool {
            return RuntimeState.inhibitIdle;
        }

        function toggle(): void {
            RuntimeState.inhibitIdle = !RuntimeState.inhibitIdle;
        }

        function enable(): void {
            RuntimeState.inhibitIdle = true;
        }

        function disable(): void {
            RuntimeState.inhibitIdle = false;
        }

        target: "idleInhibitor"
    }
}
