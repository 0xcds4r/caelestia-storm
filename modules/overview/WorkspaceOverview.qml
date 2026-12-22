pragma ComponentBehavior: Bound

import QtQuick
import QtQuick.Effects
import Quickshell
import Quickshell.Hyprland
import Quickshell.Io
import Quickshell.Wayland
import Caelestia
import Caelestia.Config
import qs.components
import qs.components.effects
import qs.services
import qs.utils

Item {
    id: root

    required property ShellScreen screen
    property bool live: true
    property double widthScale: 0.72
    property real cellSpacing: 5

    readonly property int rows: 2
    readonly property int columns: 5
    readonly property int cellCount: rows * columns
    readonly property real pad: 10

    readonly property var monitor: Hypr.monitorFor(screen)
    readonly property string activeWsAddress: monitor?.activeWorkspace?.address ?? "1"
    readonly property int activeWs: Math.max(1, Number(activeWsAddress) || 1)
    readonly property int liveGroup: Math.floor((activeWs - 1) / cellCount)
    property int pageOffset: 0
    readonly property int group: Math.max(0, liveGroup + pageOffset)
    readonly property int baseWs: group * cellCount + 1

    property int selectedCell: -1
    property int hoveredCell: -1
    property var pendingAction: null

    Process {
        id: readCursor

        command: ["hyprctl", "cursorpos"]

        stdout: StdioCollector {
            onStreamFinished: {
                const match = text.match(/(-?\d+),\s*(-?\d+)/);
                const pos = match ? [parseInt(match[1]), parseInt(match[2])] : null;
                const action = root.pendingAction;
                root.pendingAction = null;
                if (action)
                    action(pos);
            }
        }
    }

    function withCursorPosition(fn): void {
        root.pendingAction = fn;
        readCursor.running = true;
    }

    function focusWindow(addr: string, pos): void {
        const focus = `hl.dsp.focus({ window = "address:${addr}" })`;

        if (pos)
            Hypr.extras.batchMessage([`dispatch ${focus}`, `dispatch hl.dsp.cursor.move({ x = ${Math.round(pos[0])}, y = ${Math.round(pos[1])} })`]);
        else
            Hypr.dispatch(focus);
    }

    readonly property real availWidth: Math.max(320, screen.width * widthScale)
    readonly property real cellWidth: Math.floor((availWidth - pad * 2 - cellSpacing * (columns - 1)) / columns)
    readonly property real cellHeight: Math.round(cellWidth * (screen.height / screen.width))

    readonly property var hyprToplevels: Hypr.toplevels.values

    function workspaceNumber(toplevel): int {
        const addr = toplevel?.workspace?.address ?? "";
        const n = Number(addr);
        return addr !== "" && Number.isInteger(n) ? n : -1;
    }

    readonly property var windows: ToplevelManager.toplevels.values.filter(t => {
        const ws = workspaceNumber(hyprFor(t));
        return ws > group * cellCount && ws <= (group + 1) * cellCount;
    }).sort((a, b) => {
        const aa = hyprFor(a)?.address ?? "";
        const bb = hyprFor(b)?.address ?? "";
        return aa < bb ? -1 : aa > bb ? 1 : 0;
    })

    readonly property string activeWindowAddress: {
        const candidates = hyprToplevels.filter(t => t.workspace?.address === root.activeWsAddress);
        if (candidates.length === 0)
            return "";
        const sorted = candidates.slice().sort((a, b) => (a.lastIpcObject?.focusHistoryID ?? 999) - (b.lastIpcObject?.focusHistoryID ?? 999));
        return sorted[0]?.address ?? "";
    }

    readonly property int highlightedCell: root.selectedCell >= 0 ? root.selectedCell : Math.max(0, Math.min(root.cellCount - 1, root.activeWs - root.baseWs))

    function topWindowFor(ws: int): var {
        const wsWindows = windows.filter(t => workspaceNumber(hyprFor(t)) === ws);
        if (wsWindows.length === 0)
            return null;
        wsWindows.sort((a, b) => (hyprFor(a)?.lastIpcObject?.focusHistoryID ?? 999) - (hyprFor(b)?.lastIpcObject?.focusHistoryID ?? 999));
        return wsWindows[0];
    }

    // Hyprland's toplevel export does not survive a resize: a live request that is still pending
    // when the window is retiled fails, and a request made too early captures the old buffer
    // (which is then letterboxed into the new preview size) or a blank frame. During drag/drop
    // previews use single-frame captures (warm a hidden view, swap only once its buffer matches
    // the new aspect, retry failures); otherwise they run as live streams for smooth video.
    property int recaptureRev: 0
    property bool draggingAny: false
    property int geometryDelay: 15
    property int recaptureDelay: 100
    property bool staticMode: false
    property int staticRev: 0

    Timer {
        id: geometryTimer

        interval: root.geometryDelay
        repeat: false

        onTriggered: Hyprland.refreshToplevels()
    }

    Timer {
        id: recaptureTimer

        interval: root.recaptureDelay
        repeat: false

        onTriggered: root.recaptureRev++
    }

    Timer {
        id: liveResumeTimer

        interval: 750
        repeat: false

        onTriggered: root.staticMode = false
    }

    function beginStaticMode(): void {
        if (root.staticMode)
            return;

        root.staticMode = true;
        liveResumeTimer.stop();
        root.staticRev++;
    }

    function resumeLiveSoon(delay: int): void {
        if (!root.staticMode || !root.live)
            return;

        liveResumeTimer.interval = delay;
        liveResumeTimer.restart();
    }

    Timer {
        id: layoutEventTimer

        interval: 40
        repeat: false

        onTriggered: {
            if (root.live && !root.draggingAny)
                root.recapturePreviews();
        }
    }

    Connections {
        target: Hyprland

        function onRawEvent(event): void {
            if (!root.live)
                return;

            const n = event.name;
            if (n.endsWith("v2"))
                return;

            // Window/workspace changes done by keybinds (Super+Ctrl+Shift+Arrows etc.) can leave
            // live toplevel exports stalled on their last frame; rebuild them after the layout
            // event settles. Drag/drop is already handled by recapturePreviews() on release.
            if (["movewindow", "moveworkspace", "workspace", "focusedmon", "openwindow", "closewindow", "fullscreen", "changefloatingmode", "minimize", "pin", "togglegroup", "moveintogroup", "moveoutofgroup", "swapwindow"].includes(n)) {
                if (!root.draggingAny)
                    layoutEventTimer.restart();
            }
        }
    }

    function recapturePreviews(): void {
        if (!root.staticMode)
            root.beginStaticMode();

        geometryTimer.restart();
        recaptureTimer.restart();
        liveResumeTimer.interval = 750;
        liveResumeTimer.restart();
    }

    // Swapping or moving a window refocuses it, and Hyprland then yanks the cursor to the centre of
    // the new layout. Warping is switched off for the duration of the drop and restored afterwards.
    property bool noWarpsDefault: false

    Process {
        id: readNoWarps

        command: ["hyprctl", "getoption", "cursor:no_warps"]
        running: true

        stdout: StdioCollector {
            onStreamFinished: root.noWarpsDefault = text.includes("bool: true")
        }
    }

    Timer {
        id: restoreWarps

        interval: 700
        repeat: false

        onTriggered: Hypr.extras.batchMessage([`eval hl.config({ cursor = { no_warps = ${root.noWarpsDefault} } })`])
    }

    function beginNoWarp(): void {
        Hypr.extras.batchMessage(['eval hl.config({ cursor = { no_warps = true } })']);
        restoreWarps.restart();
    }

    // Finds the preview of another window in the same workspace under the given scene point
    function previewUnder(px: real, py: real, wsId: int, except: Item): Item {
        const container = previewLoader.item;

        if (!container)
            return null;

        for (let i = 0; i < container.count; i++) {
            const child = container.itemAt(i);
            if (!child || child === except || !child.visible || typeof child.homeX !== "number")
                continue;
            if (root.workspaceNumber(child.hypr) !== wsId)
                continue;
            if (px >= child.homeX && px < child.homeX + child.homeWidth && py >= child.homeY && py < child.homeY + child.homeHeight)
                return child;
        }
        return null;
    }

    // Swaps two windows directly. Unlike focus + move this never changes the focused window, so
    // Hyprland does not warp the pointer away from the drop point.
    function swapWith(moved: Item, target: Item): void {
        const movedAddr = moved.ipc?.address;
        const targetAddr = target.ipc?.address;
        if (!movedAddr || !targetAddr || movedAddr === targetAddr)
            return;

        root.beginNoWarp();
        Hypr.dispatch(`hl.dsp.window.swap({ window = "address:${movedAddr}", target = "address:${targetAddr}" })`);
    }

    // Reorders a dragged window inside its own cell: focus it and nudge it towards the dropped spot
    function moveWithinCell(moved: Item, dropX: real, dropY: real): bool {
        const movedAddr = moved.ipc?.address;
        if (!movedAddr)
            return false;

        const fromX = moved.homeX + moved.homeWidth / 2;
        const fromY = moved.homeY + moved.homeHeight / 2;
        const dx = dropX - fromX;
        const dy = dropY - fromY;

        if (Math.abs(dx) < moved.homeWidth * 0.25 && Math.abs(dy) < moved.homeHeight * 0.25)
            return false;

        const horizontal = Math.abs(dx) >= Math.abs(dy);
        const dir = horizontal ? (dx > 0 ? "r" : "l") : (dy > 0 ? "d" : "u");
        const tile = horizontal ? moved.homeWidth : moved.homeHeight;
        const steps = Math.max(1, Math.min(3, Math.round(Math.abs(horizontal ? dx : dy) / Math.max(1, tile))));

        root.beginNoWarp();
        Hypr.dispatch(`hl.dsp.focus({ window = "address:${movedAddr}" })`);
        for (let i = 0; i < steps; i++)
            Hypr.dispatch(`hl.dsp.window.move({ direction = "${dir}" })`);
        return true;
    }

    function moveVertical(dir: int): void {
        if (selectedCell < 0) {
            selectedCell = Math.max(0, Math.min(cellCount - 1, activeWs - baseWs));
            return;
        }
        const row = Math.floor(selectedCell / columns);
        const col = selectedCell % columns;
        selectedCell = Math.max(0, Math.min(rows - 1, row + dir)) * columns + col;
    }

    function moveHorizontal(dir: int): void {
        if (selectedCell < 0) {
            selectedCell = Math.max(0, Math.min(cellCount - 1, activeWs - baseWs));
            return;
        }
        selectedCell = Math.max(0, Math.min(cellCount - 1, selectedCell + dir));
    }

    function activateSelection(): void {
        const idx = selectedCell < 0 ? Math.max(0, Math.min(cellCount - 1, activeWs - baseWs)) : selectedCell;
        const ws = baseWs + idx;
        const t = topWindowFor(ws);
        const addr = hyprFor(t)?.lastIpcObject?.address;

        windowChosen();

        if (addr)
            withCursorPosition(pos => focusWindow(addr, pos));
        else
            Hypr.focusWorkspace(ws);
    }

    function changePage(dir: int): void {
        pageOffset = Math.max(-liveGroup, pageOffset + dir);
        selectedCell = -1;
    }

    WheelHandler {
        acceptedDevices: PointerDevice.Mouse | PointerDevice.TouchPad

        onWheel: event => {
            if (event.angleDelta.y > 0)
                root.changePage(-1);
            else if (event.angleDelta.y < 0)
                root.changePage(1);
            event.accepted = true;
        }
    }

    onVisibleChanged: {
        if (visible) {
            pageOffset = 0;
            selectedCell = -1;
        } else {
            hoveredCell = -1;
            root.staticMode = false;
            liveResumeTimer.stop();
        }
    }

    onActiveWsChanged: {
        if (!visible)
            return;
        pageOffset = 0;
        selectedCell = Math.max(0, Math.min(cellCount - 1, activeWs - baseWs));
    }

    function hasWindows(ws: int): bool {
        return windows.some(t => workspaceNumber(hyprFor(t)) === ws);
    }

    function hyprFor(wlToplevel) {
        const addr = wlToplevel?.HyprlandToplevel?.address;
        if (!addr)
            return null;
        return hyprToplevels.find(t => t.address === addr) ?? null;
    }

    clip: true

    signal workspaceChosen()
    signal windowChosen()

    function chooseWorkspace(ws: int): void {
        workspaceChosen();
        Hypr.focusWorkspace(ws);
    }

    implicitWidth: columns * cellWidth + (columns - 1) * cellSpacing + pad * 2
    implicitHeight: rows * cellHeight + (rows - 1) * cellSpacing + pad * 2

    Rectangle {
        id: overviewBackground

        anchors.fill: parent
        radius: Tokens.rounding.large + root.pad
        color: Colours.tPalette.m3surfaceContainer
    }

    Repeater {
        model: root.cellCount

        Rectangle {
            id: cell

            required property int index
            readonly property int ws: root.baseWs + index
            readonly property bool atLeft: index % root.columns === 0
            readonly property bool atRight: index % root.columns === root.columns - 1
            readonly property bool atTop: Math.floor(index / root.columns) === 0
            readonly property bool atBottom: Math.floor(index / root.columns) === root.rows - 1
            readonly property bool highlighted: root.hoveredCell === index

            x: root.pad + (index % root.columns) * (root.cellWidth + root.cellSpacing)
            y: root.pad + Math.floor(index / root.columns) * (root.cellHeight + root.cellSpacing)
            width: root.cellWidth
            height: root.cellHeight
            topLeftRadius: atLeft && atTop ? Tokens.rounding.large : Tokens.rounding.small
            topRightRadius: atRight && atTop ? Tokens.rounding.large : Tokens.rounding.small
            bottomLeftRadius: atLeft && atBottom ? Tokens.rounding.large : Tokens.rounding.small
            bottomRightRadius: atRight && atBottom ? Tokens.rounding.large : Tokens.rounding.small
            color: highlighted ? Colours.tPalette.m3surfaceContainerHigh : Colours.tPalette.m3surfaceContainerLow

            Text {
                anchors.centerIn: parent
                text: cell.ws
                color: Colours.tPalette.m3onSurface
                opacity: 0.2
                font.pixelSize: Math.round(root.cellHeight * 0.32)
                font.weight: Font.DemiBold
                font.family: Tokens.font.headline.large.family
            }

            MouseArea {
                anchors.fill: parent
                hoverEnabled: true

                onEntered: root.hoveredCell = cell.index
                onExited: {
                    if (root.hoveredCell === cell.index)
                        root.hoveredCell = -1;
                }
                onClicked: root.chooseWorkspace(cell.ws)
            }
        }
    }

    Rectangle {
        id: cellHover

        readonly property int idx: root.hoveredCell
        readonly property bool atLeft: idx % root.columns === 0
        readonly property bool atRight: idx % root.columns === root.columns - 1
        readonly property bool atTop: Math.floor(idx / root.columns) === 0
        readonly property bool atBottom: Math.floor(idx / root.columns) === root.rows - 1

        visible: root.hoveredCell >= 0 && root.hoveredCell !== root.selectedCell
        x: root.pad + (Math.max(0, root.hoveredCell) % root.columns) * (root.cellWidth + root.cellSpacing)
        y: root.pad + Math.floor(Math.max(0, root.hoveredCell) / root.columns) * (root.cellHeight + root.cellSpacing)
        width: root.cellWidth
        height: root.cellHeight
        z: 2500
        topLeftRadius: atLeft && atTop ? Tokens.rounding.large : Tokens.rounding.small
        topRightRadius: atRight && atTop ? Tokens.rounding.large : Tokens.rounding.small
        bottomLeftRadius: atLeft && atBottom ? Tokens.rounding.large : Tokens.rounding.small
        bottomRightRadius: atRight && atBottom ? Tokens.rounding.large : Tokens.rounding.small
        color: "transparent"
        border.width: 2
        border.color: Qt.rgba(Colours.palette.m3primary.r, Colours.palette.m3primary.g, Colours.palette.m3primary.b, 0.45)
    }

    Rectangle {
        id: cellSelection

        readonly property int idx: root.highlightedCell
        readonly property bool atLeft: idx % root.columns === 0
        readonly property bool atRight: idx % root.columns === root.columns - 1
        readonly property bool atTop: Math.floor(idx / root.columns) === 0
        readonly property bool atBottom: Math.floor(idx / root.columns) === root.rows - 1

        visible: root.highlightedCell >= 0 && root.highlightedCell < root.cellCount
        x: root.pad + (Math.max(0, root.highlightedCell) % root.columns) * (root.cellWidth + root.cellSpacing)
        y: root.pad + Math.floor(Math.max(0, root.highlightedCell) / root.columns) * (root.cellHeight + root.cellSpacing)
        width: root.cellWidth
        height: root.cellHeight
        z: 3000
        topLeftRadius: atLeft && atTop ? Tokens.rounding.large : Tokens.rounding.small
        topRightRadius: atRight && atTop ? Tokens.rounding.large : Tokens.rounding.small
        bottomLeftRadius: atLeft && atBottom ? Tokens.rounding.large : Tokens.rounding.small
        bottomRightRadius: atRight && atBottom ? Tokens.rounding.large : Tokens.rounding.small
        color: "transparent"
        border.width: 2
        border.color: Colours.palette.m3secondary
    }

    Loader {
        id: previewLoader

        anchors.fill: parent
        active: root.live
        sourceComponent: previewComponent
    }

    Component {
        id: previewComponent

        Repeater {
            model: ScriptModel {
                values: root.windows
            }

            Item {
                id: preview

                required property var modelData

                readonly property var hypr: root.hyprFor(modelData)
                readonly property var ipc: hypr?.lastIpcObject
                readonly property var mon: Hypr.monitors.values.find(m => (m.lastIpcObject?.id ?? -1) === (ipc?.monitor ?? -1)) ?? null
                readonly property int index: Math.max(0, root.workspaceNumber(preview.hypr) - root.baseWs)
                readonly property real cellX: root.pad + (index % root.columns) * (root.cellWidth + root.cellSpacing)
                readonly property real cellY: root.pad + Math.floor(index / root.columns) * (root.cellHeight + root.cellSpacing)
                readonly property var reserved: mon?.lastIpcObject?.reserved ?? [0, 0, 0, 0]
                readonly property real usableX: (mon?.x ?? 0) + (reserved[0] ?? 0)
                readonly property real usableY: (mon?.y ?? 0) + (reserved[1] ?? 0)
                readonly property real usableW: Math.max(1, (mon?.width ?? 1) - (reserved[0] ?? 0) - (reserved[2] ?? 0))
                readonly property real usableH: Math.max(1, (mon?.height ?? 1) - (reserved[1] ?? 0) - (reserved[3] ?? 0))
                readonly property real relX: ipc?.at ? Math.max(0, (ipc.at[0] - usableX) / usableW) : 0
                readonly property real relY: ipc?.at ? Math.max(0, (ipc.at[1] - usableY) / usableH) : 0
                readonly property real innerX: Math.min(relX * root.cellWidth, root.cellWidth - preview.inset)
                readonly property real innerY: Math.min(relY * root.cellHeight, root.cellHeight - preview.inset)
                readonly property real inset: 24
                // 0 = none, 1 = maximized, 2 = fullscreen, 3 = maximized + fullscreen
                readonly property int fsState: ipc?.fullscreen ?? 0
                readonly property bool fillsCell: preview.fsState === 1 || preview.fsState === 2 || preview.fsState === 3

                // A maximized or fullscreen window covers everything else on its workspace, so the
                // cell shows only that window
                readonly property var coveringWindow: {
                    const ws = preview.hypr?.workspace?.address ?? "";

                    if (!ws)
                        return null;

                    return root.windows.find(t => {
                        const h = root.hyprFor(t);

                        return h?.workspace?.address === ws && ((h?.lastIpcObject?.fullscreen ?? 0) !== 0);
                    }) ?? null;
                }
                readonly property bool covered: preview.coveringWindow !== null && preview.coveringWindow !== preview.modelData

                readonly property real homeX: preview.fillsCell ? cellX : cellX + innerX
                readonly property real homeY: preview.fillsCell ? cellY : cellY + innerY
                readonly property real homeWidth: preview.fillsCell ? root.cellWidth : Math.max(preview.inset, Math.min(ipc?.size ? (ipc.size[0] / usableW) * root.cellWidth : root.cellWidth * 0.5, root.cellWidth - innerX))
                readonly property real homeHeight: preview.fillsCell ? root.cellHeight : Math.max(preview.inset, Math.min(ipc?.size ? (ipc.size[1] / usableH) * root.cellHeight : root.cellHeight * 0.5, root.cellHeight - innerY))

                readonly property bool cellAtLeft: index % root.columns === 0
                readonly property bool cellAtRight: index % root.columns === root.columns - 1
                readonly property bool cellAtTop: Math.floor(index / root.columns) === 0
                readonly property bool cellAtBottom: Math.floor(index / root.columns) === root.rows - 1
                readonly property real minWindowRadius: Tokens.rounding.small
                readonly property real distanceFromLeft: Math.max(0, preview.homeX - preview.cellX)
                readonly property real distanceFromRight: Math.max(0, preview.cellX + root.cellWidth - (preview.homeX + preview.homeWidth))
                readonly property real distanceFromTop: Math.max(0, preview.homeY - preview.cellY)
                readonly property real distanceFromBottom: Math.max(0, preview.cellY + root.cellHeight - (preview.homeY + preview.homeHeight))
                readonly property real cornerTopLeftRadius: Math.max((cellAtLeft && cellAtTop ? Tokens.rounding.large : Tokens.rounding.small) - Math.max(distanceFromLeft, distanceFromTop), minWindowRadius)
                readonly property real cornerTopRightRadius: Math.max((cellAtRight && cellAtTop ? Tokens.rounding.large : Tokens.rounding.small) - Math.max(distanceFromRight, distanceFromTop), minWindowRadius)
                readonly property real cornerBottomLeftRadius: Math.max((cellAtLeft && cellAtBottom ? Tokens.rounding.large : Tokens.rounding.small) - Math.max(distanceFromLeft, distanceFromBottom), minWindowRadius)
                readonly property real cornerBottomRightRadius: Math.max((cellAtRight && cellAtBottom ? Tokens.rounding.large : Tokens.rounding.small) - Math.max(distanceFromRight, distanceFromBottom), minWindowRadius)

                property bool dragging: false
                property real dropHomeX: 0
                property real dropHomeY: 0
                property bool optimistic: false
                property real optimisticX: 0
                property real optimisticY: 0
                property real optimisticWidth: 0
                property real optimisticHeight: 0
                readonly property real targetX: preview.optimistic ? preview.optimisticX : preview.homeX
                readonly property real targetY: preview.optimistic ? preview.optimisticY : preview.homeY
                readonly property real targetWidth: preview.optimistic ? preview.optimisticWidth : preview.homeWidth
                readonly property real targetHeight: preview.optimistic ? preview.optimisticHeight : preview.homeHeight

                function syncPosition(): void {
                    if (preview.dragging)
                        return;

                    if (preview.x !== preview.targetX)
                        preview.x = preview.targetX;
                    if (preview.y !== preview.targetY)
                        preview.y = preview.targetY;
                }

                function setOptimistic(x: real, y: real, w: real, h: real): void {
                    preview.optimisticX = x;
                    preview.optimisticY = y;
                    preview.optimisticWidth = w;
                    preview.optimisticHeight = h;
                    preview.optimistic = true;
                    optimisticTimer.restart();
                    preview.syncPosition();
                }

                function clearOptimistic(): void {
                    if (!preview.optimistic)
                        return;

                    preview.optimistic = false;
                    optimisticTimer.stop();
                    preview.syncPosition();
                }

                function checkOptimistic(): void {
                    if (preview.optimistic
                        && Math.abs(preview.homeX - preview.optimisticX) < 1
                        && Math.abs(preview.homeY - preview.optimisticY) < 1
                        && Math.abs(preview.homeWidth - preview.optimisticWidth) < 1
                        && Math.abs(preview.homeHeight - preview.optimisticHeight) < 1)
                        preview.clearOptimistic();
                }

                // Swap the two previews' slots right away so both start gliding on release
                // instead of waiting for Hyprland's refreshed client geometry.
                function animateSwapWith(other: Item): void {
                    if (!other)
                        return;

                    const myX = preview.homeX;
                    const myY = preview.homeY;
                    const myW = preview.homeWidth;
                    const myH = preview.homeHeight;
                    const otherX = other.homeX;
                    const otherY = other.homeY;
                    const otherW = other.homeWidth;
                    const otherH = other.homeHeight;

                    Qt.callLater(() => {
                        if (!preview || !other)
                            return;

                        preview.setOptimistic(otherX, otherY, otherW, otherH);
                        other.setOptimistic(myX, myY, myW, myH);
                    });
                }

                // Two capture views are kept so a restart can warm the spare one before showing it
                property bool captureAOn: true
                property bool captureBOn: false
                property bool captureShowB: false
                property bool captureSwapping: false
                property bool captureNeedsRestart: false
                property int captureTries: 0

                Connections {
                    target: root

                    function onRecaptureRevChanged(): void {
                        preview.restartCapture();
                    }

                    function onStaticRevChanged(): void {
                        preview.restartCapture();
                    }
                }

                function captureSpare(): Loader {
                    return preview.captureShowB ? captureA : captureB;
                }

                function liveHealthy(): bool {
                    const item = preview.captureShowB ? captureB.item : captureA.item;

                    if (!item || !item.hasContent)
                        return false;

                    const iw = preview.ipc?.size?.[0] ?? 0;
                    const ih = preview.ipc?.size?.[1] ?? 0;
                    const sw = item.sourceSize?.width ?? 0;
                    const sh = item.sourceSize?.height ?? 0;

                    if (iw > 0 && ih > 0 && sw > 0 && sh > 0) {
                        const want = iw / ih;
                        const got = sw / sh;

                        if (Math.abs(want - got) > Math.max(0.02, Math.min(want, got) * 0.02))
                            return false;
                    }

                    return true;
                }

                function captureReady(): bool {
                    const loader = preview.captureSpare();
                    const item = loader.item;

                    if (!item || !item.hasContent)
                        return false;

                    // A capture started while the window is still being resized can carry the old
                    // buffer dimensions. If its aspect still differs from the window slot, the
                    // buffer would be letterboxed inside the preview; wait for the new frame.
                    const iw = preview.ipc?.size?.[0] ?? 0;
                    const ih = preview.ipc?.size?.[1] ?? 0;
                    const sw = item.sourceSize?.width ?? 0;
                    const sh = item.sourceSize?.height ?? 0;

                    if (iw > 0 && ih > 0 && sw > 0 && sh > 0) {
                        const want = iw / ih;
                        const got = sw / sh;

                        if (Math.abs(want - got) > Math.max(0.02, Math.min(want, got) * 0.02))
                            return false;
                    }

                    return true;
                }

                function armSpare(): void {
                    preview.captureTries = 0;

                    if (preview.captureShowB)
                        preview.captureAOn = true;
                    else
                        preview.captureBOn = true;

                    captureSwapTimer.restart();
                }

                function disarmSpare(): void {
                    if (preview.captureShowB)
                        preview.captureAOn = false;
                    else
                        preview.captureBOn = false;
                }

                function restartCapture(): void {
                    if (preview.captureSwapping) {
                        preview.captureNeedsRestart = true;
                        return;
                    }

                    preview.captureSwapping = true;
                    preview.captureNeedsRestart = false;
                    preview.armSpare();
                }

                function retrySpare(): void {
                    // Toggling active off and on in the same event loop turn does not recreate the
                    // ScreencopyView, so leave it off until the retry timer fires.
                    captureSwapTimer.stop();
                    preview.disarmSpare();
                    captureRetryTimer.restart();
                }

                function finishCaptureSwap(): void {
                    if (!preview.captureReady()) {
                        preview.retrySpare();
                        return;
                    }

                    captureSwapTimer.stop();
                    preview.captureShowB = !preview.captureShowB;
                    preview.disarmSpare();
                    preview.captureSwapping = false;

                    if (preview.captureNeedsRestart) {
                        preview.captureNeedsRestart = false;
                        preview.restartCapture();
                    }
                }

                Timer {
                    id: captureSwapTimer

                    interval: 25
                    repeat: true

                    onTriggered: {
                        if (!preview.captureReady()) {
                            ++preview.captureTries;

                            // Retry immediately after a failed stream, and also periodically if the
                            // export simply never delivered a usable frame (e.g. during a resize).
                            if (preview.captureNeedsRestart || preview.captureTries >= 2) {
                                preview.captureNeedsRestart = false;
                                preview.retrySpare();
                            }

                            return;
                        }

                        preview.finishCaptureSwap();
                    }
                }

                Timer {
                    id: captureRetryTimer

                    interval: 30
                    repeat: false

                    onTriggered: {
                        if (!preview.captureSwapping)
                            return;

                        if (!root.live) {
                            preview.captureSwapping = false;
                            return;
                        }

                        preview.armSpare();
                    }
                }

                Timer {
                    id: liveWatchdog

                    interval: 150
                    repeat: true
                    running: root.live && !root.staticMode && !preview.dragging && !preview.captureSwapping

                    onTriggered: {
                        // A live toplevel export can silently stall (hasContent becomes false, or
                        // it keeps the pre-resize frame) after a workspace switch/shortcut move.
                        // Rebuild it through the static spare + aspect check without waiting for
                        // a Hyprland event.
                        if (!preview.liveHealthy())
                            preview.restartCapture();
                    }
                }

                Timer {
                    id: optimisticTimer

                    interval: 450
                    repeat: false

                    onTriggered: preview.clearOptimistic()
                }

                Timer {
                    id: returnHomeTimer

                    interval: 180
                    repeat: false

                    onTriggered: {
                        // If Hyprland did not actually move the window (e.g. nudge at the edge of
                        // the layout), glide the preview back to its slot instead of leaving it
                        // at the drop point.
                        if (preview.homeX === preview.dropHomeX && preview.homeY === preview.dropHomeY) {
                            preview.x = preview.homeX;
                            preview.y = preview.homeY;
                        }
                    }
                }

                Behavior on x {
                    enabled: !dragArea.drag.active

                    Anim {
                        type: Anim.FastSpatial
                    }
                }

                Behavior on y {
                    enabled: !dragArea.drag.active

                    Anim {
                        type: Anim.FastSpatial
                    }
                }

                Behavior on width {
                    enabled: !dragArea.drag.active

                    Anim {
                        type: Anim.FastSpatial
                    }
                }

                Behavior on height {
                    enabled: !dragArea.drag.active

                    Anim {
                        type: Anim.FastSpatial
                    }
                }

                x: targetX
                y: targetY
                width: targetWidth
                height: targetHeight
                z: dragging ? 1000 : 10
                visible: !preview.covered

                onTargetXChanged: preview.syncPosition()
                onTargetYChanged: preview.syncPosition()
                onHomeXChanged: {
                    preview.checkOptimistic();
                    if (!preview.optimistic)
                        preview.syncPosition();
                }
                onHomeYChanged: {
                    preview.checkOptimistic();
                    if (!preview.optimistic)
                        preview.syncPosition();
                }
                onHomeWidthChanged: {
                    preview.checkOptimistic();
                    if (!preview.optimistic)
                        preview.syncPosition();
                }
                onHomeHeightChanged: {
                    preview.checkOptimistic();
                    if (!preview.optimistic)
                        preview.syncPosition();
                }

                Item {
                    id: frame

                    anchors.fill: parent
                    layer.enabled: true
                    layer.effect: Mask {
                        maskSource: maskRect
                    }

                    Rectangle {
                        id: maskRect

                        anchors.fill: parent
                        topLeftRadius: preview.cornerTopLeftRadius
                        topRightRadius: preview.cornerTopRightRadius
                        bottomLeftRadius: preview.cornerBottomLeftRadius
                        bottomRightRadius: preview.cornerBottomRightRadius
                        color: "black"
                        visible: false
                        layer.enabled: true
                    }

                    Rectangle {
                        anchors.fill: parent
                        topLeftRadius: preview.cornerTopLeftRadius
                        topRightRadius: preview.cornerTopRightRadius
                        bottomLeftRadius: preview.cornerBottomLeftRadius
                        bottomRightRadius: preview.cornerBottomRightRadius
                        color: Qt.rgba(Colours.palette.m3surfaceContainerHighest.r, Colours.palette.m3surfaceContainerHighest.g, Colours.palette.m3surfaceContainerHighest.b, 0.15)
                    }

                    Item {
                        id: captureArea

                        anchors.fill: parent
                        clip: true

                        Loader {
                            id: captureA

                            anchors.centerIn: parent
                            active: root.live && preview.captureAOn
                            visible: !preview.captureShowB
                            sourceComponent: captureComponent

                            readonly property real slotAspect: parent.width / Math.max(1, parent.height)
                            readonly property real srcAspect: {
                                const it = item;

                                if (it && it.hasContent && (it.sourceSize?.width ?? 0) > 0 && (it.sourceSize?.height ?? 0) > 0)
                                    return it.sourceSize.width / it.sourceSize.height;

                                return slotAspect;
                            }
                            width: parent.width * Math.max(1, srcAspect / slotAspect)
                            height: parent.height * Math.max(1, slotAspect / srcAspect)
                        }

                        Loader {
                            id: captureB

                            anchors.centerIn: parent
                            active: root.live && preview.captureBOn
                            visible: preview.captureShowB
                            sourceComponent: captureComponent

                            readonly property real slotAspect: parent.width / Math.max(1, parent.height)
                            readonly property real srcAspect: {
                                const it = item;

                                if (it && it.hasContent && (it.sourceSize?.width ?? 0) > 0 && (it.sourceSize?.height ?? 0) > 0)
                                    return it.sourceSize.width / it.sourceSize.height;

                                return slotAspect;
                            }
                            width: parent.width * Math.max(1, srcAspect / slotAspect)
                            height: parent.height * Math.max(1, slotAspect / srcAspect)
                        }
                    }

                    Component {
                        id: captureComponent

                        ScreencopyView {
                            captureSource: preview.modelData
                            // Live while the overview is idle, but paused during swaps/drags so no
                            // pending export request fails when Hyprland retiles the workspace.
                            live: root.live && !root.staticMode && !preview.captureSwapping
                            paintCursor: false

                            onStopped: preview.restartCapture()
                        }
                    }

                    Image {
                        anchors.centerIn: parent
                        width: Math.max(14, Math.min(parent.width, parent.height) * 0.34)
                        height: width
                        sourceSize.width: width * 2
                        sourceSize.height: height * 2
                        fillMode: Image.PreserveAspectFit
                        visible: UiPrefs.showOverviewIcons && status === Image.Ready
                        opacity: 0.9
                        source: Icons.getAppIcon(preview.ipc?.class ?? "", "application-x-executable")
                    }
                }

                Rectangle {
                    anchors.fill: parent
                    topLeftRadius: preview.cornerTopLeftRadius
                    topRightRadius: preview.cornerTopRightRadius
                    bottomLeftRadius: preview.cornerBottomLeftRadius
                    bottomRightRadius: preview.cornerBottomRightRadius
                    color: preview.dragging ? Qt.rgba(Colours.palette.m3primary.r, Colours.palette.m3primary.g, Colours.palette.m3primary.b, 0.16) : "transparent"
                    border.width: preview.dragging || preview.isActiveWindow ? 2 : 1
                    border.color: preview.dragging || preview.isActiveWindow ? Colours.palette.m3primary : Qt.rgba(1, 1, 1, 0.1)
                }

                MouseArea {
                    id: dragArea

                    anchors.fill: parent
                    cursorShape: Qt.PointingHandCursor

                    // Qt moves the preview itself, so the cursor never feeds back into the position
                    drag.target: preview
                    drag.threshold: 6

                    property bool dragged: false
                    property bool suppressClick: false

                    onPressed: {
                        dragArea.dragged = false;
                        dragArea.suppressClick = false;
                        root.beginStaticMode();
                    }

                    onPositionChanged: {
                        if (drag.active && !dragArea.dragged) {
                            dragArea.dragged = true;
                            preview.dragging = true;
                            root.draggingAny = true;
                            root.beginStaticMode();
                        }

                        if (drag.active) {
                            const dropX = preview.x + preview.width / 2;
                            const dropY = preview.y + preview.height / 2;
                            const col = Math.max(0, Math.min(root.columns - 1, Math.floor((dropX - root.pad) / (root.cellWidth + root.cellSpacing))));
                            const row = Math.max(0, Math.min(root.rows - 1, Math.floor((dropY - root.pad) / (root.cellHeight + root.cellSpacing))));
                            root.hoveredCell = row * root.columns + col;
                        }
                    }

                    onReleased: mouse => {
                        const wasDragging = dragArea.dragged;
                        dragArea.dragged = false;
                        dragArea.suppressClick = wasDragging;
                        preview.dragging = false;
                        root.draggingAny = false;

                        if (!wasDragging) {
                            preview.x = preview.homeX;
                            preview.y = preview.homeY;
                            return;
                        }

                        const dropX = preview.x + preview.width / 2;
                        const dropY = preview.y + preview.height / 2;
                        const col = Math.max(0, Math.min(root.columns - 1, Math.floor((dropX - root.pad) / (root.cellWidth + root.cellSpacing))));
                        const row = Math.max(0, Math.min(root.rows - 1, Math.floor((dropY - root.pad) / (root.cellHeight + root.cellSpacing))));
                        const targetWs = root.baseWs + row * root.columns + col;
                        const addr = preview.ipc?.address;
                        const currentWs = root.workspaceNumber(preview.hypr);
                        let acted = false;
                        preview.dropHomeX = preview.homeX;
                        preview.dropHomeY = preview.homeY;

                        if (targetWs !== currentWs && addr) {
                            root.beginNoWarp();
                            Hypr.dispatch(`hl.dsp.window.move({ workspace = ${targetWs}, window = "address:${addr}", follow = false })`);
                            acted = true;
                        } else if (targetWs === currentWs) {
                            // Dropped inside its own cell: swap with the window under the cursor. A swap
                            // keeps the focus untouched, so Hyprland does not warp the pointer.
                            const target = root.previewUnder(dropX, dropY, currentWs, preview);
                            if (target) {
                                preview.animateSwapWith(target);
                                root.swapWith(preview, target);
                                acted = true;
                            } else {
                                acted = root.moveWithinCell(preview, dropX, dropY);
                            }
                        }

                        if (!acted) {
                            // No layout change: glide back to the original slot and resume live.
                            Qt.callLater(() => preview.syncPosition());
                            root.resumeLiveSoon(220);
                            return;
                        }

                        // Keep the preview where it was dropped; the new home geometry will arrive
                        // from Hyprland and the position/width/height behaviours animate to it.
                        returnHomeTimer.restart();
                        root.recapturePreviews();
                    }

                    onClicked: mouse => {
                        if (dragArea.suppressClick) {
                            dragArea.suppressClick = false;
                            return;
                        }

                        const addr = preview.ipc?.address;
                        if (!addr)
                            return;
                        const pos = preview.mapToGlobal(mouse.x, mouse.y);
                        root.windowChosen();
                        root.focusWindow(addr, [pos.x, pos.y]);
                    }
                }
            }
        }
    }
}