pragma ComponentBehavior: Bound

import QtQuick
import QtQuick.Layouts
import Quickshell
import Quickshell.Io
import Caelestia.Config
import Caelestia.I18n
import qs.components
import qs.components.controls
import qs.services
import qs.modules.nexus.common

// A window declared by a plugin: `plugin window` returns a JSON descriptor, the shell renders it
// with its own components. Control changes are sent back as `plugin event <id> <json>`.
FloatingWindow {
    id: win

    required property var plugin

    property var descriptor: null
    property string currentPage: ""

    // Rows of the current page. The array is kept alive across descriptor reloads: rebuilding the
    // Repeater made every row flash after each slider move. Only the values live in a separate map,
    // which is replaced wholesale on every reload so the bindings re-evaluate without a rebuild.
    property var sections: []
    property var rowValues: ({})

    onCurrentPageChanged: win.applySections()

    function sectionsFor(pageId: string): var {
        const page = (win.descriptor?.pages ?? []).find(item => item.id === pageId);

        return page?.sections ?? [];
    }

    function sameStructure(current: var, next: var): bool {
        if (!Array.isArray(current) || current.length !== next.length)
            return false;

        for (let index = 0; index < next.length; index++) {
            const a = current[index] ?? {};
            const b = next[index] ?? {};

            if ((a.type ?? "") !== (b.type ?? "") || (a.id ?? "") !== (b.id ?? ""))
                return false;
        }

        return true;
    }

    function rowKey(row: var, index: int): string {
        return row?.id ? `${row.id}` : `#${index}`;
    }

    function rowValue(id: string, index: int, fallback: var): var {
        const key = id ? `${id}` : `#${index}`;

        return Object.prototype.hasOwnProperty.call(win.rowValues, key) ? win.rowValues[key] : fallback;
    }

    function applySections(): void {
        const next = win.sectionsFor(win.currentPage);

        if (!win.sameStructure(win.sections, next))
            win.sections = next.map(row => Object.assign({}, row));

        const values = {};
        for (let index = 0; index < next.length; index++) {
            const row = next[index] ?? {};
            values[win.rowKey(row, index)] = row.value;
        }

        win.rowValues = values;
    }

    readonly property var pages: win.descriptor?.pages ?? []
    readonly property var page: win.pages.find(p => p.id === win.currentPage) ?? win.pages[0] ?? null
    readonly property color surface: Colours.tPalette.m3surface

    function reload(): void {
        loadProc.running = true;
    }

    // Slider drags fire on every mouse move; spawning the plugin for each of them made the drag
    // feel stuck, so the latest value is sent at most every 45 ms (the last one is never dropped).
    property string pendingControl: ""
    property var pendingValue: null

    function sendThrottled(control: string, value: var): void {
        win.pendingControl = control;
        win.pendingValue = value;

        if (!throttleTimer.running)
            throttleTimer.start();
    }

    Timer {
        id: throttleTimer

        interval: 45
        repeat: false

        onTriggered: {
            if (!win.pendingControl)
                return;

            const control = win.pendingControl;
            const value = win.pendingValue;
            win.pendingControl = "";
            win.pendingValue = null;
            Plugins.sendEvent(win.plugin, control, value);
        }
    }

    // The plugin answers every control change by rewriting its descriptor. Reloading immediately
    // rebuilt the sliders mid-drag (the press was lost and the value jumped back), so reloads are
    // collected and applied once the user stops fiddling.
    // Never rebuild the rows while a slider is held: the delegate would be destroyed mid-drag.
    property int activeDrags: 0
    property bool reloadPending: false

    function scheduleReload(): void {
        if (win.activeDrags > 0) {
            win.reloadPending = true;
            return;
        }

        reloadTimer.restart();
    }

    function endDrag(): void {
        win.activeDrags = Math.max(0, win.activeDrags - 1);

        if (win.activeDrags === 0 && win.reloadPending) {
            win.reloadPending = false;
            win.scheduleReload();
        }
    }

    Timer {
        id: reloadTimer

        interval: 220
        repeat: false

        onTriggered: win.reload()
    }

    title: win.descriptor?.title ?? win.plugin.name
    color: win.surface
    surfaceFormat.opaque: false
    implicitWidth: win.descriptor?.width ?? 640
    implicitHeight: win.descriptor?.height ?? 520
    minimumSize.width: 420
    minimumSize.height: 320

    onVisibleChanged: {
        if (!visible)
            destroy();
    }

    onPluginChanged: win.reload()
    Component.onCompleted: win.reload()

    Connections {
        function onEventFinished(pluginId: string): void {
            if (pluginId === win.plugin.id)
                win.scheduleReload();
        }

        function onPluginDisabled(pluginId: string): void {
            if (pluginId === win.plugin.id)
                win.destroy();
        }

        target: Plugins
    }

    Process {
        id: loadProc

        command: [win.plugin.path, "window"]

        stdout: StdioCollector {
            onStreamFinished: {
                try {
                    win.descriptor = JSON.parse(text);
                    if (!win.pages.some(page => page.id === win.currentPage))
                        win.currentPage = win.pages[0]?.id ?? "";

                    win.applySections();
                } catch (error) {
                    console.warn(`plugin ${win.plugin.id}: invalid window descriptor: ${error}`);
                }
            }
        }
    }

    ColumnLayout {
        anchors.fill: parent
        spacing: 0

        RowLayout {
            Layout.fillWidth: true
            Layout.margins: Tokens.padding.largeIncreased
            spacing: Tokens.spacing.medium

            StyledRect {
                Layout.alignment: Qt.AlignVCenter
                implicitWidth: implicitHeight
                implicitHeight: Tokens.padding.extraLarge * 2
                radius: Tokens.rounding.full
                color: Colours.palette.m3secondaryContainer

                MaterialIcon {
                    anchors.centerIn: parent
                    text: win.descriptor?.icon ?? "tune"
                    color: Colours.palette.m3onSecondaryContainer
                    fontStyle: Tokens.font.icon.medium
                }
            }

            ColumnLayout {
                Layout.fillWidth: true
                spacing: 0

                StyledText {
                    Layout.fillWidth: true
                    text: win.title
                    font: Tokens.font.title.medium
                    elide: Text.ElideRight
                }

                StyledText {
                    Layout.fillWidth: true
                    text: win.plugin.name
                    color: Colours.palette.m3onSurfaceVariant
                    font: Tokens.font.label.small
                    elide: Text.ElideRight
                }
            }

            IconButton {
                Layout.alignment: Qt.AlignVCenter
                type: IconButton.Text
                icon: "close"

                onClicked: win.destroy()
            }
        }

        Row {
            Layout.fillWidth: true
            Layout.leftMargin: Tokens.padding.largeIncreased
            Layout.rightMargin: Tokens.padding.largeIncreased
            Layout.bottomMargin: Tokens.padding.medium
            spacing: Tokens.spacing.small
            visible: win.pages.length > 1

            Repeater {
                model: win.pages

                TextButton {
                    required property var modelData

                    type: win.currentPage === modelData.id ? TextButton.Filled : TextButton.Text
                    text: modelData.label ?? modelData.id

                    onClicked: win.currentPage = modelData.id
                }
            }
        }

        Flickable {
            Layout.fillWidth: true
            Layout.fillHeight: true
            Layout.leftMargin: Tokens.padding.largeIncreased
            Layout.rightMargin: Tokens.padding.largeIncreased
            Layout.bottomMargin: Tokens.padding.largeIncreased

            contentHeight: contentColumn.implicitHeight
            clip: true
            boundsBehavior: Flickable.StopAtBounds

            ColumnLayout {
                id: contentColumn

                width: parent.width
                spacing: Tokens.spacing.extraSmall / 2

                Repeater {
                    model: win.sections

                    DelegateChooser {
                        role: "type"

                        DelegateChoice {
                            roleValue: "section"
                            delegate: SectionHeader {
                                required property var modelData

                                first: true
                                text: modelData.text ?? ""
                            }
                        }

                        DelegateChoice {
                            roleValue: "text"
                            delegate: StyledText {
                                required property var modelData

                                Layout.fillWidth: true
                                Layout.margins: Tokens.padding.medium
                                text: modelData.text ?? ""
                                color: Colours.palette.m3onSurfaceVariant
                                font: Tokens.font.body.small
                                wrapMode: Text.Wrap
                            }
                        }

                        DelegateChoice {
                            roleValue: "info"
                            delegate: InfoRow {
                                required property var modelData
                                required property int index

                                first: true
                                last: true
                                label: modelData.label ?? ""
                                subtext: modelData.subtext ?? ""
                                value: win.rowValue(modelData.id ?? "", index, modelData.value ?? "")
                            }
                        }

                        DelegateChoice {
                            roleValue: "toggle"
                            delegate: ToggleRow {
                                required property var modelData
                                required property int index

                                first: true
                                last: true
                                text: modelData.label ?? modelData.id
                                subtext: modelData.subtext ?? ""
                                checked: win.rowValue(modelData.id ?? "", index, modelData.value) === true

                                onToggled: Plugins.sendEvent(win.plugin, modelData.id, checked)
                            }
                        }

                        DelegateChoice {
                            roleValue: "button"
                            delegate: RowButton {
                                required property var modelData

                                first: true
                                last: true
                                icon: modelData.icon ?? "chevron_right"
                                text: modelData.label ?? modelData.id
                                subtext: modelData.subtext ?? ""

                                onClicked: Plugins.sendEvent(win.plugin, modelData.id, true)
                            }
                        }

                        DelegateChoice {
                            roleValue: "textfield"
                            delegate: TextFieldRow {
                                required property var modelData
                                required property int index

                                first: true
                                last: true
                                label: modelData.label ?? modelData.id
                                subtext: modelData.subtext ?? ""
                                placeholderText: modelData.placeholder ?? ""
                                value: win.rowValue(modelData.id ?? "", index, modelData.value ?? "")

                                onEditingFinished: value => Plugins.sendEvent(win.plugin, modelData.id, value)
                            }
                        }

                        DelegateChoice {
                            roleValue: "slider"
                            delegate: SliderRow {
                                required property var modelData
                                required property int index

                                readonly property real low: modelData.min ?? 0
                                readonly property real high: modelData.max ?? 100
                                // the descriptor can ask for a precision; otherwise guess from the range
                                readonly property int decimals: modelData.decimals !== undefined && modelData.decimals !== null ? modelData.decimals : (high - low <= 2 ? 2 : (high - low <= 20 ? 1 : 0))

                                first: true
                                last: true
                                icon: modelData.icon ?? ""
                                label: modelData.label ?? modelData.id
                                valueLabel: (low + shownValue * (high - low)).toFixed(decimals)
                                value: (win.rowValue(modelData.id ?? "", index, modelData.value ?? 0) - low) / Math.max(1, high - low)

                                onMoved: value => win.sendThrottled(modelData.id, low + value * (high - low))
                                onDragStarted: win.activeDrags++
                                onDragFinished: win.endDrag()
                            }
                        }

                        DelegateChoice {
                            roleValue: "webview"
                            delegate: Item {
                                required property var modelData

                                Layout.fillWidth: true
                                implicitHeight: modelData.height ?? 280

                                ClipRect {
                                    anchors.fill: parent
                                    radius: Tokens.rounding.medium

                                    WebSnapshot {
                                        anchors.fill: parent
                                        url: modelData.url ?? ""
                                        captureWidth: 900
                                        captureHeight: Math.round(parent.height) || 280
                                        refreshInterval: modelData.refresh ?? 60000
                                    }
                                }
                            }
                        }

                        DelegateChoice {
                            roleValue: "choice"
                            delegate: ConnectedRect {
                                id: choiceRoot

                                required property var modelData
                                required property int index

                                first: true
                                last: true
                                Layout.fillWidth: true
                                implicitHeight: choiceColumn.implicitHeight + Tokens.padding.medium * 2

                                ColumnLayout {
                                    id: choiceColumn

                                    anchors.fill: parent
                                    anchors.margins: Tokens.padding.medium
                                    anchors.leftMargin: Tokens.padding.largeIncreased
                                    anchors.rightMargin: Tokens.padding.largeIncreased
                                    spacing: Tokens.spacing.small

                                    StyledText {
                                        Layout.fillWidth: true
                                        text: choiceRoot.modelData.label ?? choiceRoot.modelData.id
                                        font: Tokens.font.body.small
                                    }

                                    Flow {
                                        Layout.fillWidth: true
                                        spacing: Tokens.spacing.small

                                        Repeater {
                                            model: choiceRoot.modelData.options ?? []

                                            TextButton {
                                                required property var modelData

                                                readonly property bool active: win.rowValue(choiceRoot.modelData.id ?? "", choiceRoot.index, choiceRoot.modelData.value ?? "") === (modelData.value ?? "")

                                                type: active ? TextButton.Filled : TextButton.Text
                                                text: modelData.text ?? modelData.value ?? ""

                                                onClicked: Plugins.sendEvent(win.plugin, choiceRoot.modelData.id, modelData.value)
                                            }
                                        }
                                    }
                                }
                            }
                        }

                        DelegateChoice {
                            roleValue: "gallery"
                            delegate: ConnectedRect {
                                id: galleryRoot

                                required property var modelData
                                required property int index

                                first: true
                                last: true
                                Layout.fillWidth: true
                                implicitHeight: galleryColumn.implicitHeight + Tokens.padding.medium * 2

                                ColumnLayout {
                                    id: galleryColumn

                                    anchors.fill: parent
                                    anchors.margins: Tokens.padding.medium
                                    anchors.leftMargin: Tokens.padding.largeIncreased
                                    anchors.rightMargin: Tokens.padding.largeIncreased
                                    spacing: Tokens.spacing.small

                                    StyledText {
                                        Layout.fillWidth: true
                                        text: galleryRoot.modelData.label ?? galleryRoot.modelData.id
                                        font: Tokens.font.body.small
                                    }

                                    Flow {
                                        id: galleryFlow

                                        Layout.fillWidth: true
                                        spacing: Tokens.spacing.small

                                        Repeater {
                                            model: galleryRoot.modelData.options ?? []

                                            Item {
                                                id: card

                                                required property var modelData
                                                required property int index

                                                readonly property bool active: win.rowValue(galleryRoot.modelData.id ?? "", galleryRoot.index, galleryRoot.modelData.value ?? "") === (modelData.value ?? "")

                                                width: Math.max(120, (galleryFlow.width - galleryFlow.spacing) / 2)
                                                height: thumbClip.height + titleText.implicitHeight + Tokens.spacing.extraSmall + 14

                                                Rectangle {
                                                    id: frame

                                                    anchors.fill: parent
                                                    radius: Tokens.rounding.medium
                                                    color: card.active ? Colours.palette.m3secondaryContainer : Colours.palette.m3surfaceContainerHigh
                                                    border.width: card.active ? 2 : 1
                                                    border.color: card.active ? Colours.palette.m3primary : Colours.palette.m3outlineVariant
                                                }

                                                ClipRect {
                                                    id: thumbClip

                                                    anchors.left: parent.left
                                                    anchors.right: parent.right
                                                    anchors.top: parent.top
                                                    anchors.margins: 5
                                                    height: Math.round(width * 9 / 16)
                                                    radius: Tokens.rounding.small
                                                    color: Colours.palette.m3surfaceContainerHighest

                                                    Image {
                                                        id: thumb

                                                        anchors.fill: parent
                                                        source: card.modelData.image ?? ""
                                                        fillMode: Image.PreserveAspectCrop
                                                        asynchronous: true
                                                        cache: true
                                                        sourceSize.width: 480
                                                        sourceSize.height: 270
                                                    }

                                                    MaterialIcon {
                                                        anchors.centerIn: parent
                                                        visible: thumb.status !== Image.Ready
                                                        text: "wallpaper"
                                                        color: Colours.palette.m3onSurfaceVariant
                                                    }

                                                    Rectangle {
                                                        visible: (card.modelData.badge ?? "") !== ""
                                                        anchors.right: parent.right
                                                        anchors.bottom: parent.bottom
                                                        anchors.margins: 6
                                                        width: badgeText.implicitWidth + 12
                                                        height: badgeText.implicitHeight + 6
                                                        radius: Tokens.rounding.small
                                                        color: Qt.rgba(0, 0, 0, 0.55)

                                                        StyledText {
                                                            id: badgeText

                                                            anchors.centerIn: parent
                                                            text: card.modelData.badge ?? ""
                                                            color: "white"
                                                            font: Tokens.font.label.small
                                                        }
                                                    }
                                                }

                                                StyledText {
                                                    id: titleText

                                                    anchors.left: parent.left
                                                    anchors.right: parent.right
                                                    anchors.top: thumbClip.bottom
                                                    anchors.leftMargin: 8
                                                    anchors.rightMargin: 8
                                                    anchors.topMargin: Tokens.spacing.extraSmall
                                                    text: card.modelData.text ?? card.modelData.value ?? ""
                                                    font: Tokens.font.label.small
                                                    color: card.active ? Colours.palette.m3onSecondaryContainer : Colours.palette.m3onSurface
                                                    elide: Text.ElideRight
                                                    maximumLineCount: 2
                                                    wrapMode: Text.Wrap
                                                    textFormat: Text.PlainText
                                                }

                                                StateLayer {
                                                    anchors.fill: frame
                                                    radius: frame.radius
                                                    color: card.active ? Colours.palette.m3onSecondaryContainer : Colours.palette.m3onSurface
                                                    onClicked: Plugins.sendEvent(win.plugin, galleryRoot.modelData.id, card.modelData.value)
                                                }
                                            }
                                        }
                                    }
                                }
                            }
                        }
                    }
                }
            }
        }
    }
}
