# Local changes to the caelestia shell

This folder is a fork of `/etc/xdg/quickshell/caelestia` (copied 2026-11-11).
Quickshell prefers `~/.config/quickshell/<name>`, so the packaged config from
`/etc/xdg` is no longer read. After `pacman -Syu` (a `caelestia-shell` update)
you have to re-sync and re-apply the patches below.

## 1. `modules/bar/components/workspaces/Workspace.qml`

- `hasWindows` is hard-coded to `false` — the second row of window icons is gone,
  one cell per workspace.
- The `Loader { id: windows }` block (window icon list) was removed.
- `iconToplevel` (the active window of the workspace, otherwise the last one) and
  `appIcon` (`Icons.getAppIcon(class)` — the real icon from the `.desktop` entry)
  were added.
- `appIconComponent` (an `Image`) was added, and `indicator.sourceComponent` now
  returns: occupied workspace → app icon, otherwise shape/text/icons per `displayType`.
- The active workspace is highlighted with a `MultiEffect` shadow (shadowScale 1.24,
  shadowColor `m3primary`) on the icon container, only while `focused` — the outline
  follows the icon's own silhouette instead of drawing a pill over it.
- `import QtQuick.Effects` was added.

## 2. `modules/bar/components/workspaces/Workspaces.qml`

`Hypr.toggleSpecial("special")` was removed from `MouseArea.onClicked` — clicking the
already active workspace no longer opens/closes the special workspace (and no longer
shows its star). Such a click is a no-op now.

## 3. Workspace overview (new module)

`modules/overview/WorkspaceOverview.qml` — a 2×5 grid of workspaces with window previews
(a `ScreencopyView` per Wayland toplevel, refreshed periodically), drag & drop of windows
between workspaces (`hl.dsp.window.move`), click on a window (focus) and on a workspace (jump).

- The workspace grid follows the illogical-impulse `end-4` overview look: one rounded
  `surfaceContainer` panel with 10 px padding and 5 px gaps, `surfaceContainerLow` cells
  with large outer / small inner corner radii, the workspace number drawn large in every
  cell, the active workspace outlined in `m3secondary`, and hovered/drop-target cells
  brightened to `surfaceContainerHigh`.
- Previews are clamped into their cell and rounded with `Mask` (`layer.effect`) using
  per-corner radii computed from their distance to the cell edge (so they nest cleanly
  inside the outer/inner cell radii). Each thumbnail has a subtle border overlay and a
  centred app icon, like end-4.
- Window geometry is computed relative to the monitor's *usable* area (`reserved` from
  Hyprland), so a window fills the whole cell — no bar-shaped cut-out.
- The workspace number is drawn large under the windows in every cell (like end-4); the
  active window gets a 2px `m3primary` outline, other previews a subtle 1px border.
- Windows can be dragged inside a cell with the mouse: the preview follows the pointer
  (`MouseArea.drag.target`, `drag.threshold: 6`, no position bindings while dragging) and a
  drop on a sibling calls `hl.dsp.window.swap({ window, target })`, which reorders the
  tiles without touching the focused window.
- `walk`-free drag: the preview position is set only by Qt, so the cursor never feeds back
  into the geometry; behaviour animations are disabled while `dragArea.drag.active`.
- Previews use single-frame `ScreencopyView`s instead of live screencopy streams. A live
  Hyprland toplevel export request that is pending while the window is retiled fails, and a
  request made too early captures the old buffer or a blank frame. Single-frame views have no
  pending request during a resize, so the old preview stays on screen until a fresh hidden
  view is ready.
- Each preview keeps two capture views (`captureA`/`captureB`). Normally the visible view runs
  as a live stream (`live: true`) for smooth realtime thumbnails. On mouse press / drag start
  `staticMode` is enabled: every preview swaps to a single-frame hidden view (with no pending
  export request), then after a drop the geometry is refreshed, a fresh static frame is warmed
  and swapped in only once its buffer aspect matches the new slot; failed or stale views are
  torn down and retried. 750 ms after the drop `staticMode` is cleared and the visible views
  switch back to live.
- Hyprland events while the overview is open (`movewindow`, `workspace`, `moveworkspace`,
  `openwindow`, `closewindow`, fullscreen/floating/minimize/group changes) trigger a 40 ms
  debounced `recapturePreviews()` even if `staticMode` is already active, so rapid consecutive
  `Ctrl+Super+Shift+Arrows` moves keep refreshing the grid instead of leaving cells empty.
- While in live mode a 150 ms `liveWatchdog` per preview checks that the visible
  `ScreencopyView` still has content and matches the window aspect; a silently stalled export
  (no `stopped` signal) is rebuilt through the static spare automatically, even without a
  Hyprland event.
- Drop transitions are animated: the dragged preview stays at the drop point and its
  x/y/width/height glide to the new home geometry (`Behavior ... Anim.FastSpatial`).
  For a same-cell swap the two previews optimistically exchange their slot rects right away
  (`animateSwapWith()` / `setOptimistic()`), so both start moving on release instead of
  waiting for Hyprland's refreshed client geometry; `syncPosition()` keeps x/y in sync even
  when only one coordinate changes (the drag breaks the QML bindings). Captures swap in the
  background under the cover-cropped old frame. If Hyprland does not move the window (e.g.
  a nudge at the edge of the layout), `returnHomeTimer` glides the preview back to its slot.
- Capture loaders are centred in a clipped area and sized to cover their slot using the
  capture's `sourceSize` aspect, so any transient stale frame crops to fill the tile instead
  of showing black bars. `previewUnder()` iterates the `Repeater` with `count`/`itemAt()`
  (a Repeater has no `children`), and windows are sorted by Hyprland address so moving a
  window does not recreate delegates.
- `UiPrefs.showOverviewIcons` (default `true`, persisted in `ui-prefs.json`) hides the app
  icons on window previews. Exposed in Nexus → Panels → Launcher → Display → "Window icons in
  overview".
- Swapping or moving a window refocuses it and Hyprland yanks the cursor to the centre of
  the new layout. Warping is disabled for the drop with Lua `hl.config({ cursor = {
  no_warps = true } })` (`beginNoWarp()`) and restored 700 ms later from the value read at
  startup (`hyprctl getoption cursor:no_warps`), because `keyword cursor:no_warps` does not
  work with the Lua config parser.
- Previews for maximized/fullscreen windows (`ipc.fullscreen != 0`) fill the whole cell
  (`fillsCell`) instead of being placed by their captured geometry, and the cell shows *only*
  that window: every other preview of the same workspace is hidden (`coveringWindow` /
  `covered`), because the compositor stacks the maximized window above them.

Navigation (`modules/launcher/Content.qml` + `WorkspaceOverview.qml`):

- `←/→` — previous/next window, `↑/↓` — by grid columns;
- `Enter` — jump to the selected workspace: focus its window if there is one, otherwise
  just switch workspace; the launcher closes;
- mouse wheel — pages through workspace groups (1–10, 11–20, …);
- the selection moves across all cells, including empty ones;
- changing the workspace with keybinds (`CTRL+SUPER+←/→`, etc.) while the overview is open
  resets the page and moves the selection to the active workspace;
- `hl.dsp.focus({ window })` makes Hyprland warp the cursor to the screen centre, so window
  focus and the cursor restore are sent in a single message
  (`Hypr.extras.batchMessage`: `dispatch focus` + `dispatch cursor.move`) — no visible jump.
  Switching workspace does not warp, so nothing is needed there.

`modules/launcher/Content.qml`:

- `readonly property bool showOverview: search.text.length === 0`;
- `WorkspaceOverview` was added to `listWrapper` (visible while the search is empty) and
  `ContentList` is hidden; `listWrapper` sizes switch between grid and list;
- clicking a workspace closes the launcher (`screenState.launcher = false`);
- `Keys.onReturnPressed` on the search bar was removed: it swallowed Return before the
  `TextInput` could emit `accepted`, so Enter never launched the highlighted app. Overview and
  clipboard modes are handled inside `onAccepted` instead;
- the search field takes focus every time the launcher opens (`forceActiveFocus()` in the
  `launcher` change handler) — with the always-alive content the `Component.onCompleted` focus
  grab only ran at shell start, which made Esc/typing flaky;
- the query is cleared when the launcher *opens* (not when it closes): clearing on close made
  the workspace overview pop up during the close animation while a search was running;
- the dashboard is hidden while a search is running (`onTextChanged` → `dashboard = launcher && text === ""`).

Result: `SUPER` opens the stock caelestia launcher (search at the bottom); while the query
is empty the workspace grid is shown above it, and typing switches back to the app list.

## 4. Utilities inside the launcher

- `modules/overview/UtilitiesPanel.qml` (new) — a wrapper over `qs.modules.utilities.cards.Toggles`
  with its own `PersistentProperties` (`reloadableId: "overviewUtilities"`).
- `modules/overview/KeepAwakeCard.qml` (new) — an own Keep awake card with a controllable
  height: it receives `overview.cellHeight` so it matches the first cell row. The stock card
  is disabled (`utilities.cards.keepAwake: false`).
- `modules/utilities/cards/Toggles.qml` — volume and brightness rows were added to the
  Quick toggles card (`StyledSlider`, mouse wheel), the monitor comes from
  `Brightness.getMonitorForScreen(screenState.modelData)`. Clicking the speaker icon mutes:
  `Audio.toggleMute()` remembers the volume, sets it to 0 and mutes; a second click restores
  the previous level (the slider and `%` show 0 %). The card got a `minHeight` property so
  its bottom edge lines up with the second cell row.
- `services/Audio.qml` — `toggleMute()` added.
- `modules/launcher/Content.qml` — on an empty query a full-width `Row` is shown: the
  workspace grid on the left, utilities on the right.
- `shell.json`: `utilities.cards.recorder: false` (Screen recorder card removed),
  `osd.enabled: false` (the volume/brightness OSD is disabled, everything lives in the launcher).
- `modules/drawers/Interactions.qml` — hovering the corner no longer opens utilities
  (`screenState.utilities = showUtilities` → no-op); the `caelestia:utilities` shortcut still
  opens the panel standalone.

## 4b. Notifications tab in the dashboard

- `modules/dashboard/NotificationsTab.qml` (new) — a tab with the active notifications.
  The cards are custom (icon / summary / body / app name / time / close button) instead of
  the stock `Notification.qml`: its text cross-fade glitched when the card width was bound
  to the list width (title drawn twice on top of itself). Cards fill the pane width, a
  counter and a clear-all button sit in the header, plus an empty state. The pane height
  follows the content (`implicitHeight` of the column, list capped at 460 px and scrolls).
  Cost control: at most 30 entries, summary/body rendered as short **plain-text** excerpts
  (120/220 chars) instead of markdown, `cacheBuffer: 0` — long notifications used to make the
  tab lag badly.
- `modules/dashboard/Content.qml` — the tab is added to `dashboardTabs`
  (icon `notifications`, always enabled).

## 4c. Clipboard panel (Super+V)

- `modules/overview/ClipboardPanel.qml` (new) — clipboard history from `cliphist list`
  (first 60 entries), uniform rows: text is two-line elided, image entries get a real
  thumbnail (`cliphist decode` into `/tmp/caelestia-clip/<id>.png`, decoded lazily) and a
  `PNG 703×616 · 97 KiB` label. Click or `↑/↓` + `Enter` copies via `wl-copy`; the `✕` on a
  row deletes that entry (`cliphist list | awk | cliphist delete`), the `delete_sweep` icon
  in the header wipes all (`cliphist wipe`); `Delete` removes the selected row, `Esc` closes.
  No search input in this mode — the launcher's search bar is hidden. Rows have a hover
  highlight (`m3surfaceContainerHighest`).
- `components/ScreenState.qml` — new `clipboardMode` flag.
- `modules/Shortcuts.qml` — global shortcut `caelestia:clipboard`
  (`Super+V`): opens the launcher in clipboard mode, again — closes it.
- `modules/launcher/Content.qml` — in clipboard mode the overview, app list and search bar
  are hidden and the panel is shown; keyboard focus is moved to it.
- `modules/launcher/services/Apps.qml` — `fallback()`: if the C++ searcher returns no results
  for a non-empty query, a plain case-insensitive substring match over
  `DesktopEntries.applications` is used, so a search never comes back empty when the app exists.
- `modules/launcher/Content.qml` — live previews start 220 ms after the launcher opens
  (`previewsLive`), so the open animation is not competing with screencopy startup.
- `modules/dashboard/Wrapper.qml` — the dashboard content is kept alive after the first open
  (`wasOpened`); rebuilding the calendar/media/performance panes on every open was the main
  source of the sluggishness.
- `modules/launcher/Wrapper.qml` — the loader is `active: true` again: the launcher content is built
  once at startup, so opening it is just an animation (live previews are still gated by
  `live: screenState.launcher`). Costs ~60 MiB RSS.
- `modules/launcher/Wrapper.qml` — passes the flag through and keeps the dashboard closed
(`dashboard = launcher && !clipboardMode`), so the clipboard is a standalone panel.
On close the flag is cleared by a 280 ms timer *after* the drawer finished hiding, otherwise
the normal launcher flashed during the close animation.

## 5. Recorder state does not freeze

`services/Recorder.qml` — the `pidof` poll runs while `refCount > 0 || props.running`, so the
recording state and timer keep updating when no card is on screen. `start()`/`stop()` are
guarded against double invocation (the CLI toggles when a recording already exists), and the
poll never spawns the CLI while `commandProc` is still running.

## 6. Keep awake survives a shell restart

`PersistentProperties` does not write state to disk (no file exists), so Keep awake was reset on
every shell restart. `IdleState.qml` (instantiated in `shell.qml`) writes
`~/.local/state/caelestia/idle-inhibited` on `RuntimeState.inhibitIdle` change and restores it on
startup; since upstream 2.6 the in-memory flag lives in `Caelestia.State.RuntimeState`.
In `KeepAwakeCard` and the stock `IdleInhibit` card the toggle does not write unless the value
actually differs (protection against binding echo).

`daemons/IdleInhibit.qml` also holds a logind idle inhibitor through
`systemd-inhibit --what=idle --mode=block` while enabled. The Wayland inhibitor alone can be
ignored by Hyprland after monitor/lock cycles, and `hypridle` only honors logind's `idle` block,
so without it the lock screen/DPMS/suspend still fired. `--what=idle` is enough for all idle
timers (including hypridle's suspend listener) and deliberately does not block explicit
sleep/manual suspend or the critical-battery hibernate. Both processes are wrapped with
`setpriv --pdeathsig SIGTERM` so a crashed/killed shell cannot leave a stale inhibitor behind.
`daemons/IdleMonitors.qml` checks `RuntimeState.inhibitIdle` directly (and Storm's
`modules/IdleMonitors.qml` check was carried over to it) so the shell's own idle timeouts and
lock-before-sleep handlers stay off too if timeouts are configured.

## 7. Settings → About branding

`modules/nexus/pages/AboutPage.qml` — the hero title is "Caelestia Storm", the version line is
`v2.5.0 | STORM 1.0`, and `AnimatedLogo` was replaced with an `Image`
(`assets/storm-logo.png`, 128×128).

## 8. Dashboard only together with Super

- `shell.json`: `dashboard.showOnHover: false` — the top panel no longer expands on edge hover.
- `modules/launcher/Wrapper.qml`: a `Connections` block on `screenState` keeps
  `dashboard = launcher`.
- `modules/drawers/Interactions.qml`: the dashboard hover block *and* the
  `onContainsMouseChanged` reset only run when `dashboard.showOnHover` is enabled.
  Previously `screenState.dashboard = showDashboard` ran on every mouse move with
  `showOnHover: false`, so the panel opened by the launcher was closed again a few
  milliseconds later — that's why it "sometimes didn't appear".

## 8b. Launcher dismisses tray popouts

`modules/launcher/Wrapper.qml` — when the launcher opens, `panels.popouts.hasCurrent = false`
and `panels.bar.closeTray()` are called, so an open tray menu (SNI popout) no longer stays on
top of the overview.
`modules/drawers/Interactions.qml` — while `screenState.launcher` is true, hovering the bar no
longer calls `bar.checkPopout()`, so tray popouts/tooltips don't render behind the launcher.

## 8c. Taskbar position (left / right / top / bottom)

- `services/BarPos.qml` (new) — `position`, kept in `~/.local/state/caelestia/bar-position`
  (the C++ config is packaged, so no new key there); derived `vertical`, `onLeft/onRight/onTop/onBottom`.
  `set()` only writes the state file and updates the property: every consumer is bound to `BarPos`,
  so the bar re-lays itself out in place (no shell restart, no lost popouts/drawers).
- `modules/bar/BarWrapper.qml` — orientation aware: the thickness animates on the width axis for a
  vertical bar and on the height axis for a horizontal one.
- `modules/bar/Bar.qml` — `GridLayout` (`columns: vertical ? 1 : -1` / `rows: vertical ? -1 : 1`),
  axis-aware padding, spacer fill, entry margins and popout/wheel coordinates.
- `modules/bar/components/StatusIcons.qml`, `Tray.qml`, `Clock.qml`, `ActiveWindow.qml` — horizontal
  variants (`GridLayout`/`RowLayout`, axis-aware sizes, rotation and popout centres) positioned with
  plain `x`/`y` bindings. Conditional anchors (`anchors.left: cond ? item : undefined`) must not be
  used here: assigning `undefined` does not detach an anchor at runtime, so a live position switch
  collapsed the icon rows (the status pill and tray lost their icons).
- `modules/bar/components/workspaces/Workspaces.qml` — a `Row` of `Workspace` delegates for the
  horizontal pill with explicit sizes and a per-cell `MouseArea` declared *after* the delegate so it
  actually receives the click. The vertical content is hidden in horizontal mode
  (`visible: root.vertical`) — it used to keep rendering and produce duplicate icons. No extra
  highlight/background is drawn: the active workspace is shown by its own icon only
  (`OccupiedBg`/`GapMarkers`/`ActiveIndicator` stay vertical-only, their geometry is built on
  `LazyListView.layoutY/preferredHeight`).
- `modules/drawers/Regions.qml` — the click-through mask is XOR'd with the window, so the base region
  has to cover the screen *without* the bar's edge; the insets are now computed per side from
  `BarPos`. The base region previously assumed a left bar, so a horizontal bar (and every empty
  workspace, where `dragMaskPadding` is 80) landed inside the click-through area and the whole bar
  ignored clicks. Child regions are offset from the bar side (`bar.implicitHeight` for a horizontal
  bar) and the popout region shrinks on the height axis when the bar is horizontal.
- `modules/bar/popouts/ClipWrapper.qml` — orientation aware: on a horizontal bar the popout is
  centred on the hovered entry's x and slides down from the bar (`height` animation) instead of being
  pinned to the left edge and positioned by `y`. The position is clamped so the whole popout
  background (which is a little wider than the content) stays on screen.
- `modules/drawers/ContentWindow.qml` — the popout background's extra width (deform padding) is
  added on the left only for a vertical bar (so the panel tucks under the bar) and split evenly for a
  horizontal one, so the popout content is centred in its background.
- `modules/bar/Bar.qml` — `checkPopout()` hit-tests status icons by their own geometry (the
  `GridLayout`'s width lagged behind its children, so `childAt` missed them in horizontal mode).
- `modules/bar/popouts/Wrapper.qml` — the wrapper now takes its own width/height from the content
  (`width/height: nonAnim*`). It is positioned with plain `x`/`y`, so without this it stayed 0x0 and
  the popout content was centred around a zero-size origin — the panel showed, but its contents were
  pushed half outside, i.e. "half empty".
- `modules/bar/popouts/ClipWrapper.qml` — the child wrapper is positioned with `x`/`y` bindings
  instead of conditional anchors; assigning `undefined` to `anchors.top`/`verticalCenter` collapsed
  the wrapper's height to 0.
- `modules/bar/popouts/ActiveWindow.qml` — width falls back to the preview size (when
  `Hypr.activeToplevel` was momentarily null the implicit width went negative and the popout
  rendered invisible). `Bar.checkPopout()` additionally only opens this popout when
  `Hypr.activeToplevel` exists: Quickshell only learns the active window from Hyprland *events*, so
  right after a shell restart (with a window already focused) it is `null` and the popout was a
  large empty panel with just an icon.
- `modules/drawers/Interactions.qml` — `onPressed` also calls `bar.checkPopout()`, so the entries
  open on click and not only on hover (hover was unreliable and left the bar dead in horizontal mode).
- `modules/drawers/ContentWindow.qml` — panel blob `y` offset follows the bar (`panel.y + bar.implicitHeight`
  for a horizontal bar), otherwise the dashboard/launcher background stayed as an empty strip under the bar.
- `modules/drawers/ContentWindow.qml`, `Panels.qml`, `Interactions.qml` — bar slot placed with explicit
  geometry, panels inset from the bar side (left/right/top/bottom), hover region and popout coordinate
  follow the orientation; the blob background cut (`borderLeft`/`borderTop`) follows the bar's side.
- `modules/drawers/Exclusions.qml` — the exclusive zone (the screen area the bar reserves) is moved to
  the bar's edge: top/bottom for a horizontal bar, left/right for a vertical one.
- `modules/bar/components/Tray.qml` — the collapsed (compact) tray only applies to a vertical bar; in a
  horizontal one the icons overflowed the reserved width and overlapped the neighbouring entries.
- `modules/nexus/pages/panels/TaskbarPanel.qml` — `SelectRow` for the position with `Left` and `Top`
  (bottom/right are implemented but not exposed).
- `modules/drawers/Interactions.qml` — missing `qs.services` import added (`BarPos`).

## 8d. Weather card toggles °F/°C

`modules/dashboard/dash/SmallWeather.qml` and `modules/dashboard/WeatherTab.qml` (the big card) —
a `MouseArea` over the card switches
`GlobalConfig.services.weatherUnits` between `Fahrenheit` and `Celsius` (same value the Nexus
Language & Region page writes).

## 8e. Clock toggles 24h/12h

`modules/bar/components/Clock.qml` — a `MouseArea` over the clock switches
`GlobalConfig.services.clockFormat` between `TwelveHour` and `TwentyFourHour`.

## 8f. Hide the taskbar (Alt+J)

- `services/BarPos.qml` — session-only `hidden` flag + `toggleHidden()`.
- `modules/bar/BarWrapper.qml` — `shouldBeVisible`/`exclusiveZone` respect `BarPos.hidden`, so the
  bar collapses and windows take the freed space.
- `modules/Shortcuts.qml` — global shortcut `caelestia:barToggle`.
- Hyprland bind: `ALT + J → hl.dsp.global("caelestia:barToggle")`.

## 9. `~/.config/caelestia/shell.json`

- `bar.workspaces.activeIndicator: false` — the stock filled pill indicator is disabled,
  otherwise it repaints/covers the app icon;
- `bar.workspaces.shown: 10`, `bar.statusIcons`: `kbLayout` + `microphone` on,
  `lockStatus`/`bluetooth` removed;
- `modules/bar/components/StatusIcons.qml`: a click router on the pill — clicking the
  microphone entry toggles mic mute (`Audio.toggleMicMute()`), other entries stay as before;
- `services/Tunnel.qml` (new) — polls `ip route get 1.1.1.1` every 5 s and reports whether the
  default route goes through a tunnel (`tun*`, `tap*`, `wg*`, `ppp*`, tailscale, …);
- `modules/bar/components/StatusIcons.qml`: the network icon becomes a `vpn_lock` globe while
  `Tunnel.active`, and the pill routes clicks to the entry under the cursor (mic = mute toggle);
- `services/Hypr.qml`: `kbLayout` falls back to the last known value — `activeKeymap` is
  briefly empty while Hyprland reloads devices (caps/num lock, layout switch), which used to
  show `??`. The layout list parser also accepts descriptions with commas/digits now;
- `utilities.toasts.kbLayoutChanged: false` — no popup on layout change.

## How to update (after a package update)

```sh
cp -a /etc/xdg/quickshell/caelestia/. ~/.config/quickshell/caelestia/
# then re-apply the sections above
```

Or drop the fork entirely and go back to the stock config:
`rm -rf ~/.config/quickshell/caelestia && caelestia shell -r -d`

## Plugins

- **Rule:** whenever the plugin protocol grows, extend `plugins/api/src/lib.rs` in the same
  change (builders, parsers, docs in its README) so plugin authors get the helper immediately.
- Plugin API: `info`, `schemes`, `actions` + `run <action>`, `widgets` (a list of taskbar items, each
  clickable via `run click <widget id>`; the old single `widget` still works), and windows: `window` returns a descriptor (`title`, `pages[]` with `label`/`icon` and
  `sections[]`) rendered by `modules/nexus/PluginWindow.qml` with the shell's own components
  (`section`, `text`, `info`, `toggle`, `button`, `textfield`, `slider`, `choice`). Control changes
  are sent as `event <id> <json>`; the window re-reads the descriptor when the plugin is done. `scripts/plugins-widgets.sh` polls widget-capable plugins every minute; `Plugins.widgets`
  feeds the taskbar, `Plugins.widgetSignature` keeps the bar's repeater stable so a poll only updates
  the widget text instead of rebuilding the bar.
- `scripts/plugins-scan.sh` + `services/Plugins.qml` — plugins are executables discovered in
  `~/.config/caelestia/plugins` and `~/.local/share/caelestia/plugins` (a bare executable, or a
  directory with an executable named `plugin`). Each is asked for `info` and `schemes` JSON; the
  scan runs through a single shell process and is exposed as `Plugins.plugins` / `Plugins.schemes`.
- `scripts/scheme-from-seed.py` — expands a seed colour into the full palette via
  `caelestia.utils.material.generator.gen_scheme`, writes `scheme.json` and runs
  `apply_colours()`, so plugin schemes theme terminals/GTK/Qt just like `caelestia scheme set`.
  The stored scheme name is `dynamic` because the CLI only accepts names that resolve to a scheme
  file shipped in the read-only package.
- Web views: `components/WebSnapshot.qml` + `scripts/webview-snapshot.sh` render a page with
  headless Chromium into a PNG and refresh it (default 60 s). Embedding QtWebEngine directly aborts
  the shell — Chromium wants argv that Quickshell's launcher does not pass ("Argument list is empty
  … base::CommandLine cannot be properly initialized") — so plugin web views are snapshots.
  Available as the `webview` window row and as desktop cards with a `url`.
- `modules/background/DesktopWidgets.qml` — desktop widgets from the `desktop` plugin command:
  cards (`icon`, `title`, `text`, `subtext`, `width`) placed by `anchor`
  (`top-left`/`top-right`/`bottom-left`/`bottom-right`/`center`) + `margin`, or absolute `x`/`y`.
  They live in the background window, so they sit under every window on the wallpaper.
- `modules/nexus/pages/PluginsPage.qml` (page index 5, previously a placeholder) — installed plugins
  with a per-plugin toggle, a trash button (inline "Delete …?" confirmation), action buttons and
  import / rescan.
  A plugin directory may ship `icon.{png,svg,jpg,jpeg,webp}` (or `<id>.<ext>` next to a bare
  executable); `scripts/plugins-scan.sh` reports it and the card shows it on the left.
- `scripts/plugin-unpack.py` + `scripts/plugin-remove.py` — `.stormpack` is a plain zip with a custom
  extension, laid out as `<plugin-id>/plugin …`. Import extracts it into
  `~/.config/caelestia/plugins` (rejecting absolute paths and `..`), restores the executable bit and
  rescans; removal deletes the plugin file/directory from the plugin directories only.
  The import dialog uses the shell's `FileDialog` with a `*.stormpack` filter.
  `scripts/plugin-pack.py` is kept as a CLI helper for packing plugins (`--all` or one id).
- `modules/nexus/pages/wallandstyle/ColourSelect.qml` — "Plugin schemes" chips; the applied one is
  tracked in `UiPrefs.appliedPluginScheme` and cleared when a built-in scheme is picked.
- `services/UiPrefs.qml` — persists `disabledPlugins` and `appliedPluginScheme`.
- `plugins/pallete/` — buildable Rust example (`cargo build --release`) with the helper crate, a
  dependency-free helper module: JSON `Fields` builder, `Plugin`/`Scheme`/`Action`/`Widget`/
  `Desktop`/`Window`+`Page`+`Row` builders, `Event` parsing and a `key=value` `State` store.

## Settings → Updates

`modules/nexus/pages/UpdatesPage.qml` (the page was a placeholder) — the Nexus "Updates" page now:

- shows the Storm checkout: installed commit (`git rev-parse` in the shell directory) and the current
  `main` commit (`git ls-remote`, no API limits), with **Update Storm** (`git pull --ff-only`, stderr
  included in the message) or **Install Storm** (runs `install.sh` in the terminal) when the config
  is missing, plus **Restart shell**;
- lists `caelestia-shell`, `caelestia-cli` and `quickshell-git` with their installed version and the
  pending `old → new` when there is one (`checkupdates`, falling back to `pacman -Qu`, plus
  `paru -Qua` for the AUR);
- counts the remaining pending updates and previews the first dozen of them as "system libraries",
  with **Update packages** opening `paru -Syu --needed …` in the configured terminal;
- **Check for updates** re-runs the whole chain (installed commit → remote → versions → repo
  updates → AUR updates).

The page state and the `Process` objects live in an invisible `Item` (a `PageBase` is an `Item`, so
`Process` cannot be its direct child) and the visual root only mirrors it with readonly properties.

## Background effects (plugins) + StormSnow

- **One poll:** `scripts/plugins-poll.sh` walks the plugin directories once and prints
  `kind <TAB> id <TAB> json` for widgets, desktop cards, effects and binds; `Plugins.applyPoll()`
  splits that back into the four lists. Before, four separate scripts each re-ran `info` for every
  plugin — five process spawns per plugin per minute instead of one.
- **Keyboard shortcuts:** a plugin that declares `binds` and answers `binds` with
  `[{"id": "toggle", "key": "CTRL + SUPER + SHIFT + S", "description": "..."}]` gets those keys
  registered: `scripts/plugins-binds.sh` polls them, `Plugins.binds` keeps the list,
  `registerBinds()` writes `hl.bind(...)` through `Hypr.extras.batchMessage` (unbinding the old set
  first) and `modules/Shortcuts.qml` instantiates a `GlobalShortcut` per bind, so a press ends up as
  `run bind <id>` on the plugin. Binds are dropped when the plugin is disabled/removed and
  re-registered after a Hyprland config reload (which drops runtime binds). Needs the Lua config;
  without it the binds are skipped.
- **Protocol:** a plugin declares the `effects` capability and answers `effects` with
  `{"effects": [{"type": "shader", "fragment": "shaders/snow.frag.qsb", "timeScale": 1,
  "uniforms": {"density": 0.35, "wind": 0.3}}]}`; only `shader` is understood, everything else is
  ignored so an older shell survives a newer plugin.
  `scripts/plugins-effects.sh` polls effect-capable plugins (same discovery as the other
  scripts), `services/Plugins.qml` keeps `Plugins.effects` and re-reads them when a plugin event
  finishes, on the minute timer and after the scan; `forgetPlugin()` drops the effects of a
  disabled/removed plugin so nothing is left animating.
- **Cost:** `PluginShader` renders at `renderScale` (descriptor field, `Effect::render_scale()`,
  0.5 = a quarter of the pixels) and pushes a frame at most 30 times a second; StormSnow ships
  `0.5`. Measured on a 1080p screen with an RTX 2070: idle shell 23 %, snow on the wallpaper
  +3–5 %, snow on the overlay +8–12 % (the compositor recomposites a full-screen layer every frame,
  which is why the overlay is opt-in).
- **Placement:** `"layer": "overlay"` draws the effect in its own full-screen surface above every
  window (`modules/background/EffectOverlay.qml`: overlay layer, `ExclusionMode.Ignore`,
  `WlrKeyboardFocus.None`, empty `WlrLayershell.mask`, so it is click-through), `"background"`
  (default) keeps it on the wallpaper. `"monitors": ["HDMI-A-1"]` restricts an effect to some
  connectors — `EffectLayer` filters by `screenName` (`Plugins.effectOnScreen`).
  Hyprland's catch-all `layerrule = xray` blurs every layer surface, so the overlay namespace needs
  `blur = false, xray = false`. The shell applies that rule itself on startup and after every
  `configreloaded` (`services/Hypr.qml:reloadDynamicConfs()`), because a rule in the compositor
  config alone did not always win over the `.*` one; keeping the same line in
  `~/.config/hypr/hyprland/rules.lua` as well is harmless.
- **Shaders:** the shell binds `time`, `resolution` and `qt_Opacity` and maps the descriptor's
  uniforms (number → `float`, `true/false` → `bool`, `#rrggbb` → `vec4`, 2–4 numbers → `vecN`).
  `modules/background/PluginShader.qml` builds the `ShaderEffect` for the descriptor (rebuilding
  only when the uniform *names* change, otherwise writing the values through) and drives `time`
  with a `FrameAnimation`. Shaders must be baked (`qsb --qt6 -o x.frag.qsb x.frag`, needs
  `qt6-shadertools`) and return premultiplied colour.
- `plugins/snow/shaders/snow.frag` — the snowfall itself: three layers of hashed cells, every flake
  falling and wrapping inside its own cell, so density / wind / speed change without rebuilding
  anything. Its uniforms are `density`, `wind`, `flakeSize` and `strength`; the fall speed is the
  descriptor's `timeScale`. The output is **premultiplied** — a ShaderEffect returning
  `vec4(1,1,1,a)` is blended by Qt Quick as solid white (premultiplied alpha), the white has to be
  scaled by the alpha. The shell used to carry its own `Snow.qml`/`snow` effect type; that is gone,
  the plugin now ships the shader through the generic `shader` effect.
- `modules/background/BackgroundEffects.qml` — hosts the effects right after `DesktopWidgets`, so
  the snow falls behind the windows and in front of the desktop cards. It is a background-layer
  effect: it can’t draw on top of windows, a maximized/fullscreen window simply covers it.
- `modules/nexus/common/SliderRow.qml` — sliders in plugin windows own their value while the
  handle is held (`localValue` + 400 ms hold): the descriptor reload after every event used to
  snap the slider back and replay the fill animation. `PluginWindow` debounces those reloads
  (220 ms), defers them while a slider is dragged and throttles slider events to one plugin call
  per 45 ms. `StyledSlider.animateFill` (off in `SliderRow`) drops the fill animation.
- `modules/nexus/PluginWindow.qml` — the rows are no longer rebuilt on reload: `sections` keeps the
  same array and only a freshly built `rowValues` map (`id`/`#index` → value) is replaced, so the
  delegates re-read their value without a flash. Rebuilding the `Repeater` on every plugin answer
  was what made all sliders blink after a single move.
- Slider values are formatted from `decimals` in the descriptor (new: `Row::Slider { decimals }` /
  `api::slider(..)`) or guessed from the range (≤2 → 2 digits, ≤20 → 1, else integer), and
  `SliderRow.shownValue` feeds the label while the handle is held so it counts up live.
- `plugins/api/` — `storm-plugin-api`, the shared helper crate for Rust plugins (JSON builders,
  `Plugin`/`Scheme`/`Effect`/`Widget`/`Window` builders, `Event` parsing, the `key=value` state
  store). Plugins depend on it by path (`plugins/Cargo.toml` is their workspace); it used to be a
  copy-pasted `api.rs` inside the example.
- `plugins/snow/` — the StormSnow plugin (id `storm-snow`) as its own Rust crate, shipped with its
  shader in `shaders/`: presets (Light / Even / Blizzard / Custom), sliders for
  density, wind, fall speed and flake size in a Nexus window and `run toggle|status|reset`. Presets overwrite the sliders, moving a slider switches
  the preset to Custom; state lives in `$XDG_STATE_HOME/snow.conf`. `plugins/snow/install.sh`
  builds it and installs the binary into `~/.config/caelestia/plugins/snow`.
- `plugins/api/src/lib.rs` — `Capability::Effects`, an `Effect` builder (`.num`, `.bool`,
  `.text`) and `effects()`; the example README documents the new command. The example itself moved to `plugins/pallete` and is now
  called `StormPallete`.

## Colour scheme picker

`modules/nexus/pages/wallandstyle/ColourSelect.qml` — the "Colours" sub-page of Wallpaper & style was
a placeholder, now it picks the scheme:

- scheme chips (`dynamic` + every scheme shipped with `caelestia scheme`) and flavour chips, shown
  only for schemes that have more than one flavour;
- variant dropdown (`tonalspot` … `content`) and a "random scheme" row;
- everything runs through `caelestia scheme set`. `-m` is passed only when the scheme cannot imply
  the mode itself — flavours like catppuccin `latte`/rosepine `dawn` are light by definition, and
  forcing `-m dark` produced mismatched palettes.
- `services/Colours.qml` now also exposes `variant` (read from `scheme.json`).

## Default handlers (Apps page)

`services/MimeDefaults.qml` + `scripts/mime-defaults.sh` — reads `xdg-mime query default` /
`gio mime` for a curated list of URI schemes and MIME types (`https`, `mailto`, `tg`, `tonsite`,
`magnet`, `inode/directory`, `text/plain`, `video/mp4`, `audio/mpeg`, `image/png`,
`application/pdf`) and writes changes back with `xdg-mime default`.

`modules/nexus/common/BlobPopup.qml` — the popup trigger icon is `expand_more`: the previous
`view_apps` glyph is missing from the bundled icon font and rendered as three tofu boxes that
overflowed the circular button.
`modules/nexus/common/PopupRow.qml` — the label column gets `Layout.preferredWidth: 0` and the
trigger a right margin: without it the column kept its full text width and pushed the trigger button
past the row's right edge (it was drawn over the card border and got clipped by the panel).
`modules/nexus/Nexus.qml` — the pages are wrapped in a `ClippingRectangle` with the panel's rounding,
so scrolling content can never draw outside the card's rounded corners.
`modules/nexus/pages/AppsPage.qml` — the old "Default applications" section is now "Shell
applications" (terminal / playback / file manager are used by the shell itself for launcher actions
and recordings) and the dead "Audio" row was dropped; the system-wide handlers live in the
"System handlers" section below. The app picker list sizes to its content
(`min(contentHeight, available space)`) instead of always filling the maximum popup height, so a
2-app list is two rows tall. `keepPopupAsChild: !popup.open`: a closed `PopupRow` used to be
reparented to the window's interaction wrapper, which took the trigger button out of the flickable, so
it neither faded nor clipped at the top/bottom edge while scrolling. Now only the open popup is
reparented.
`modules/nexus/pages/AppsPage.qml` — a "System handlers" section built from `PopupRow`: each row
shows the current handler and opens a list of the registered apps (checkmark on the active one).
Desktop-entry ids from mimeapps keep a `.desktop` suffix while Quickshell stores them without, so
`entryFor()` tries both before falling back to the raw id.

## Edge clicks are click-through

`modules/drawers/Regions.qml` — the input region of the drawers surface was inset by
`border.clampedThickness` (10 px) on every side without a bar, so the outermost 10 px of the screen
belonged to the shell. A browser's scrollbar sits exactly there and could not be grabbed. The insets
are now `pad` only (`dragMaskPadding`, which is 0 whenever the workspace has windows or drag-to-open
is off) plus the bar's own width; the decorative border no longer takes input.
Closed panels used to leave a `borderThickness` (10 px) strip along their edge for an easier grab —
`session`, `sidebar` and `osd` stacked three of those on the right edge, which still swallowed a
browser scrollbar. `Regions.extra(scale)` now returns 0 while a panel is fully hidden, so an open
panel keeps its 10 px margin and a closed one takes nothing.

## Drag-to-open strip

`ContentWindow.dragMaskPadding` reserves only a thin strip at the screen edge
(`min(12, max(dragThreshold))`) while the gesture is enabled — the config thresholds are 30–80 px,
which used to leave the whole border unclickable when it applied to a workspace with windows. With
the switch off (or `resize_on_border` on) the strip is 0 and the edges stay click-through, so
scrollbars and window borders work. Enabling "Resize windows on the border" also switches
drag-to-open off (`UiPrefs.setResizeOnBorder`); the drag toggle is disabled while it is on.

## Window resize on the border

`resize_on_border` is off in the Hyprland configs (`config/decorations.lua`,
`hyprland/general.lua`) and exposed as a toggle in Nexus → Panels ("Resize windows on the border").
`UiPrefs.resizeOnBorder` (persisted) is applied through `hl.config({ general = { resize_on_border
= … } })` in `Hypr.applyWindowOptions()` on shell start, on `configreloaded` and when the toggle
changes, so the setting survives a shell restart even though the packaged config cannot be edited.

## Drag-to-open switch

`UiPrefs.panelsDragOpen` now gates *every* edge drag in `modules/drawers/Interactions.qml`: the
dashboard (top), the launcher (bottom), the session menu and the sidebar (right). Before, only the
top and bottom panels checked the switch, so the right edge kept opening panels with the option off.
The Panels page subtext lists the three edges. The right side is also suppressed while the
launcher or dashboard is visible (`rightAllowed`), and opening either of them closes an already
open session menu / sidebar instead of leaving it on screen behind the panel.

`services/UiPrefs.qml` (new) — small persisted preferences (`~/.local/state/caelestia/ui-prefs.json`),
currently `panelsDragOpen` (default `true`).

- `modules/drawers/Interactions.qml` — the dashboard (top) and launcher (bottom) drag handlers are
  gated on it.
- `modules/drawers/ContentWindow.qml` — `dragMaskPadding` returns 0 when the switch is off, so the
  screen edges stay fully clickable instead of reserving a dead strip for dragging.
- `modules/nexus/pages/PanelsPage.qml` — new "Behaviour" section with the toggle above the panel list.

## Weather retry

`services/Weather.qml` — `fetchWeatherData()` got an error callback: open-meteo answers `503` when it
rate-limits, and without a retry the dashboard stayed on "No weather" until the next hourly refresh.
Failed requests now retry with a 5 → 30 minute backoff (`fetchRetries`, `retryTimer`), reset on success.

## Installer dependencies

`install.sh` now installs its own dependencies: `quickshell-git`, `caelestia-shell`, `caelestia-cli`
(plus `git`) are checked with `pacman -Q` and installed through `paru`/`yay` after a confirmation
(`-y` skips the prompt, `--no-deps` skips this step, non-Arch systems use `--no-deps`).
The old "missing packages" warnings for individual libraries are gone — they come as dependencies of
`caelestia-shell`/`caelestia-cli`.

## About: device name

`utils/SysInfo.qml` reads the mainboard DMI fields (`board_vendor` / `board_name`) first and falls
back to `sys_vendor` / `product_name`: desktops commonly leave the system fields as "To Be Filled By
O.E.M.", which `sanitiseDmi()` drops, so the Device row rendered empty. Version string bumped to
`STORM 1.4` (now `STORM 1.9`).

## Crash: KDE icon engine on the render thread

The shell crashed (SIGSEGV) inside `KIconEngine::createPixmap`, from
`IconImageProvider::requestPixmap` — Quickshell resolves `image://icon/<name>` on a worker thread
while KDE's icon engine (loaded because `QT_QPA_PLATFORMTHEME=kde`) is not thread safe.

`utils/Icons.qml` → `getTrayIcon()` now strips the `image://icon/` prefix from tray icons, turns
absolute paths into `file://` URLs and resolves themed names to a file with
`Quickshell.iconPath(name, true)` in the GUI thread, so tray icons no longer go through the icon
provider. (The last tray update before the crash was nm-applet switching `nm-signal-75` →
`nm-signal-100`.) Other name-based images (launcher apps, notifications) already
used `Quickshell.iconPath`.

The remaining `image://icon/...` sources were the tray **menu**, notification images and
`CachingIconImage`; they all go through `Icons.resolveIcon()` now, which turns the URL into a real
file (or into `""` when the theme has no such icon) in the GUI thread.

If it ever recurs, run the shell without the KDE platform theme for that process:
`hl.exec_cmd("env QT_QPA_PLATFORMTHEME= caelestia shell -d")` in `hyprland/execs.lua` — Qt's own
icon loader is mutex-protected, at the cost of KDE-specific icon lookup.

## Verification checklist (read before touching the bar)

Learned the hard way — never leave the machine in a half-tested state.

- **Key injection:** send explicit press *and* release (`ydotool key 1:1`, wait, `ydotool key 1:0`).
  A bare `ydotool key 1` can emit only the release, which looks exactly like a dead Escape key.
  Never leave a virtual device with stuck keys; if keys misbehave, re-send the releases first and
  only then blame the config.
- **Shell restarts:** batch edits, then `caelestia shell -k` + `caelestia shell -d` once. Do not
  restart after every one-line change.
- **Always restore the working state before reporting done:**
  - `~/.local/state/caelestia/bar-position` = `left`;
  - keyboard layout back to `us` (`hyprctl switchxkblayout <main-kbd> 0`) — clicking the layout
    popout during testing switches it for real;
  - no drawers/popouts left open;
  - `hyprctl monitors` → `reserved` matches the bar side;
  - screenshot both orientations when the bar layout changed.

## Visualiser: only while something plays

`modules/background/Visualiser.qml` — cava keeps emitting frames in silence, so the bars repainted
the whole wallpaper around the clock (13 % of the GPU at 1080p). `shouldBeActive` now also needs
`audible`, which is driven by `Audio.cava.values` (> 0.01) and released 2 s after the last
non-zero frame.

## Lock: no more "unlock, prompt again"

`modules/lock/Lock.qml` — the unlock used to happen only at the end of the unlock animation; if the
animation was interrupted, or when the lock came from `loginctl lock-session` (hypridle) instead of
PAM, `locked` stayed true and the screen came back. Now:

- `requestLock(debounceMs)` is the single entry point for every lock request (shortcut, IPC,
  `lockRequested`, `aboutToSleep`); a logind request within 15 s of an unlock is a repeat and is
  ignored;
- `unlockFallback` forces `locked = false` 900 ms after an unlock if the animation did not finish;
- after unlocking the shell runs `loginctl unlock-session`, clearing logind's `LockedHint` (while it
  stayed `yes`, logind kept re-sending `Lock` in a tight loop — ~900 requests/s were being
  suppressed);
- `hypridle.conf` now calls `caelestia shell lock lock` instead of `loginctl lock-session`, so the
  idle lock never goes through logind in the first place.

## Overview: no black tiles after dragging

Dragging windows inside a cell or between cells used to leave some preview tiles black until the
launcher was closed and reopened. `modules/overview/WorkspaceOverview.qml`:

- the window model is sorted by Hyprland window address, so moving a window does not reorder the
  `ScriptModel` and recreate its preview delegate;
- `previewUnder()` iterates the `Repeater` with `count`/`itemAt()` instead of `children` (Repeater
  has no children), so dropping onto another window actually swaps them;
- captures are paused while a drop is being applied (`freezeCaptures` -> `ScreencopyView.live`),
  the hidden spare capture is rebuilt 450 ms later after Hyprland has retiled and clients have
  committed, and live capture resumes 1.2 s after the drop;
- after a same-cell swap the drop handler asks `Hyprland.refreshToplevels()` for fresh geometry:
  Hyprland's `window.swap` does not emit the `movewindow` event the shell listens to, so the
  preview rectangles stayed at the old layout while the captures showed the new window shape,
  leaving black bars inside the tiles;
- `captureReady()` requires the spare view to exist and report `hasContent`, the swap is aborted
  instead of showing an empty view, and a restart requested while a swap is in flight is queued
  for after it finishes.

## Version 1.9

Rebased on upstream caelestia-shell 2.6.0: Hyprland 0.57 workspace addresses, the new
`Caelestia.State` runtime/persistent state, hybrid idle inhibit, lock restore and face-auth
refactor, screen rounding, video wallpapers with pause/resume, the OSD/sidebar/utilities
`showOnHover` controls and the updated README/install flow. Storm's bar, workspace overview,
notifications tab, plugins, clipboard panel, mime handlers and Lock/unlock patches were ported
to the new APIs; `daemons/` moved in, `services/IdleInhibitor.qml` became
`daemons/IdleInhibit.qml`, and `modules/Shortcuts.qml` became `daemons/Shortcuts.qml`.

## Version 1.8

Keep awake now actually prevents idle lock/DPMS/suspend: a logind idle inhibitor backs up the
Wayland one (`hypridle` honors it) and the shell's own idle monitors check the toggle directly.
The inhibitor only blocks `idle`, so manual suspend and critical-battery hibernate still work.

## Version 1.7

Overview drag inside a cell, the `effects`/`binds` plugin API with the StormSnow plugin, a real
Nexus → Updates page, the drag-to-open switch covering every edge, and the GPU work (visualiser
only while audible, shader effects at half resolution and 30 fps).

## Version 1.6

Background effects for plugins and the StormSnow plugin — procedural snowfall on the wallpaper with
presets, wind and density, controlled from a Nexus window or a taskbar widget.

## Version 1.5

Bumped to `STORM 1.5` for the overview work: mouse drag inside a workspace cell
(`hl.dsp.window.swap`), capture restarts after a drop without blanking the tiles, and
maximized/fullscreen windows shown alone in their cell.


## 5. Video wallpaper audio (`components/widgets/WallpaperVisual.qml`, new)

Caelestia's `Caelestia.Multimedia.Visual` only wires a `VideoOutput` into its C++ `VisualSource`
(no `AudioOutput`, no volume property), so video wallpapers are silent.

- `components/widgets/WallpaperVisual.qml` (new) mirrors the `Visual` API used by
  `WallpaperImpl.qml` (`source`, `playing`, `animate`, `unloadDelay`, `ready`) and dispatches:
  stills/GIFs to the stock `Visual`, videos (`.mp4 .mkv .webm .mov .avi`) to a plain
  `MediaPlayer` (`loops: Infinite`, `VideoOutput` with `PreserveAspectCrop`) with an `AudioOutput`.
- Audio follows the Storm Wallpaper Engine plugin state: a `FileView` with `watchChanges` reads
  `~/.local/state/storm-wallpaperengine.conf` (`mute`, `volume` 0–100) and updates `AudioOutput`
  live. Defaults to muted when the file is missing.
- `WallpaperImpl.qml` uses `WallpaperVisual { id: live }` instead of `Visual`.
- Disabling the plugin silences the video audio: `WallpaperVisual` also watches
  `$XDG_STATE_HOME/caelestia/disabled-plugins` and forces `AudioOutput.muted` when
  `storm-wallpaperengine` is listed there (stock Caelestia behaviour).
- Restart the shell (`caelestia shell -r` or `-k` then `-d`) after syncing this folder; a
  running quickshell does not pick the new file up on its own.

## 6. Plugin disable hook (`services/Plugins.qml`)

`Plugins.notifyPluginDisabled(pluginId)` runs `<plugin> run disable` when a plugin is switched off
or removed, and once for every plugin already disabled when the shell loads. Plugins use it to
release detached runtime resources (`StormWallpaperEngine` kills its `linux-wallpaperengine`
process, drops pending restarts, and restores the wallpaper that was active before the plugin's
one — falling back to `assets/wallpaper.webp` — so disabling it leaves no live wallpaper running).


## 7. Plugin gallery row (`modules/nexus/PluginWindow.qml`)

New `gallery` row type rendered by `PluginWindow`: a two-column `Flow` of clickable cards with a
rounded thumbnail (`ClipRect` + `Image`, `PreserveAspectCrop`), title, optional corner badge and
an active border (`m3secondaryContainer` + `m3primary`) for the current value. Clicking sends
`event <id> <value>` exactly like `choice`. Descriptor: `{type:"gallery", id, label, value,
options:[{value, text, image, badge}]}` (`image` is a `file://` URL). API:
`storm-plugin-api 0.3.0` adds `Row::Gallery`, `Thumb`, `thumb()`, `thumb_badge()`.
