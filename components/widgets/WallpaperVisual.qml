pragma ComponentBehavior: Bound

import QtQuick
import QtMultimedia
import Quickshell
import Quickshell.Io
import Caelestia.Config
import Caelestia.Multimedia

// Drop-in replacement for Caelestia.Multimedia's Visual that also plays the audio track of
// video wallpapers. Caelestia's own VisualSource only wires a VideoOutput, so videos are silent;
// stills still go through Visual, videos go through a plain MediaPlayer with an AudioOutput.
//
// Audio follows the Storm Wallpaper Engine plugin settings (mute/volume in
// ~/.local/state/storm-wallpaperengine.conf) and updates live when the plugin writes them.
Item {
    id: root

    property string source: ""
    property bool playing: true
    property bool animate: true
    property int unloadDelay: 10000
    readonly property bool ready: isVideo ? videoReady : stillReady
    readonly property bool isVideo: isVideoSource(source)

    property bool videoReady: false
    readonly property bool stillReady: stillLoader.item?.ready ?? false

    // Storm Wallpaper Engine audio settings: muted by default so a freshly applied video does not
    // start blasting audio before the user turns sound on in the plugin.
    property bool audioMuted: true
    property real audioVolume: 0.15
    // When StormWallpaperEngine is disabled its audio control is gone too: stay silent like stock
    // Caelestia rather than playing video audio nobody can mute from the plugin any more.
    property bool pluginEnabled: true
    readonly property string stateRoot: Quickshell.env("XDG_STATE_HOME") || `${Quickshell.env("HOME")}/.local/state`
    readonly property string audioConfigPath: `${stateRoot}/storm-wallpaperengine.conf`
    readonly property string disabledPluginsPath: `${stateRoot}/caelestia/disabled-plugins`

    function isVideoSource(path: string): bool {
        const lower = String(path).toLowerCase();
        return [".mp4", ".mkv", ".webm", ".mov", ".avi"].some(ext => lower.endsWith(ext));
    }

    function applyAudioConfig(text: string): void {
        let muted = true;
        let volume = 0.15;

        for (const line of text.split("\n")) {
            const separator = line.indexOf("=");
            if (separator < 0)
                continue;

            const key = line.slice(0, separator).trim();
            const value = line.slice(separator + 1).trim();

            if (key === "mute")
                muted = value !== "false";
            else if (key === "volume") {
                const parsed = Number.parseFloat(value);
                if (!Number.isNaN(parsed))
                    volume = Math.max(0, Math.min(1, parsed / 100));
            }
        }

        root.audioMuted = muted;
        root.audioVolume = volume;
    }

    function applyDisabledPlugins(text: string): void {
        root.pluginEnabled = !text.split("\n").some(line => line.trim() === "storm-wallpaperengine");
    }

    opacity: !animate || ready ? 1 : 0
    clip: true

    Behavior on opacity {
        NumberAnimation {
            duration: Tokens.anim.durations.expressiveDefaultEffects
            easing: Tokens.anim.expressiveDefaultEffects
        }
    }

    onSourceChanged: {
        videoReady = false;
        if (isVideo && playing)
            Qt.callLater(() => videoLoader.item?.syncPlayback());
    }

    FileView {
        path: root.audioConfigPath
        watchChanges: true
        printErrors: false

        onLoaded: root.applyAudioConfig(text())
        onFileChanged: reload()
    }

    FileView {
        path: root.disabledPluginsPath
        watchChanges: true
        printErrors: false

        onLoaded: root.applyDisabledPlugins(text())
        onFileChanged: reload()
        onLoadFailed: root.pluginEnabled = true
    }

    Loader {
        id: stillLoader

        anchors.fill: parent
        active: !root.isVideo
        sourceComponent: stillComponent
    }

    Loader {
        id: videoLoader

        anchors.fill: parent
        active: root.isVideo
        sourceComponent: videoComponent
    }

    Component {
        id: stillComponent

        Visual {
            source: root.source
            playing: root.playing
            animate: root.animate
            unloadDelay: root.unloadDelay
        }
    }

    Component {
        id: videoComponent

        Item {
            id: videoSurface

            function syncPlayback(): void {
                if (root.playing) {
                    if (player.playbackState !== MediaPlayer.PlayingState)
                        player.play();
                } else if (player.playbackState === MediaPlayer.PlayingState) {
                    player.pause();
                }
            }

            function updateReady(): void {
                const status = player.mediaStatus;
                root.videoReady = status === MediaPlayer.LoadedMedia || status === MediaPlayer.BufferingMedia
                    || status === MediaPlayer.BufferedMedia || status === MediaPlayer.EndOfMedia;
            }

            Component.onCompleted: {
                updateReady();
                syncPlayback();
            }

            Connections {
                target: root

                function onPlayingChanged(): void {
                    videoSurface.syncPlayback();
                }
            }

            MediaPlayer {
                id: player

                source: root.source
                loops: MediaPlayer.Infinite
                autoPlay: false
                videoOutput: videoOut
                audioOutput: audioOut

                onMediaStatusChanged: videoSurface.updateReady()
                onPlaybackStateChanged: videoSurface.updateReady()
            }

            VideoOutput {
                id: videoOut

                anchors.fill: parent
                fillMode: VideoOutput.PreserveAspectCrop
                endOfStreamPolicy: VideoOutput.KeepLastFrame
            }

            AudioOutput {
                id: audioOut

                muted: root.audioMuted || !root.pluginEnabled
                volume: root.audioVolume
            }
        }
    }
}
