# Storm Wallpaper Engine

A Caelestia Storm plugin that lets you use your **Steam Wallpaper Engine** wallpapers on the Linux
desktop, picked right from Nexus.

The plugin finds every Wallpaper Engine project on the machine by itself:

- Steam Workshop items in every Steam library (`steamapps/workshop/content/431960/*`), including
  secondary drives listed in `libraryfolders.vdf`, plus flatpak/snap Steam paths;
- local projects from `steamapps/common/wallpaper_engine/projects`;
- an optional extra folder (for example a `wallpaper_engine/projects` copied from a Windows drive).

Open **Settings → Plugins → Storm Wallpaper Engine** and press the open button.

## What it does with each type

| Project type | How it is shown |
|--------------|-----------------|
| `video` (mp4/webm/mkv/mov/avi) | Applied natively with `caelestia wallpaper -f <file>`: the shell plays it with its transitions and adapts the colour scheme to the first frame. |
| `scene` / `web` | Rendered by [`linux-wallpaperengine`](https://github.com/Almamu/linux-wallpaperengine) when installed (`yay -S linux-wallpaperengine-git`). Its preview image is applied through `caelestia wallpaper` first for colours, and the renderer is launched on the wallpaper layer. Switching to a video wallpaper stops the renderer. |
| `application` / `preset` | Listed as unsupported (cannot run on Linux). |

Videos can optionally be symlinked into `~/Pictures/Wallpapers/Wallpaper Engine/` (the
*Add videos to the Caelestia wallpaper library* toggle, on by default). That makes them appear in
the normal **Nexus → Wallpaper & style** picker and the launcher's `wallpaper ` search too — the
plugin only adds a link, it never copies the video.

## Plugin window

- **Wallpapers** — search box, a two-column **preview grid** of all playable WE projects (thumbnail
  from the project's `preview.jpg`/`preview.png`, or the first frame of `preview.gif` rendered once
  with ffmpeg into `~/.cache/storm-wallpaperengine/thumbs/`; a small badge marks video/scene/web),
  click a preview to apply, *Apply selected*, *Random wallpaper*, the library-symlink toggle and
  *Link all video wallpapers*.
- **Renderer** — everything for `linux-wallpaperengine`:
  - *FPS limit* (10–120, default 30 → `--fps`);
  - *Hardware decoding* (`auto` / `nvdec-copy` / `no` → `--hwdec`);
  - *Pause while a fullscreen app is open* (off → `--no-fullscreen-pause`);
  - *Mouse parallax* and *Mouse interaction* (off → `--disable-parallax` / `--disable-mouse`);
  - *Mute wallpaper audio* / *Wallpaper volume*: for scene/web projects on → `--silent`, off →
    `--volume 0…100`; the same state is read live by the local shell's `WallpaperVisual.qml`, which
    plays the audio track of native video wallpapers (Caelestia's stock player has no audio output).
    *Audio-reactive visuals* (off → `--no-audio-processing`);
  - *Apply renderer settings now* / *Stop scene renderer*;
  - **Properties of the selected scene/web wallpaper**: `linux-wallpaperengine --list-properties`
    is parsed into toggles, sliders, combo choices, colour fields (`#rrggbb`) and text inputs.
    Changes are saved per project as `--set-property name=value` in
    `~/.local/state/storm-wallpaperengine-props.conf`; *Reset properties to defaults* removes them.
    The list is cached in `$XDG_RUNTIME_DIR/storm-wallpaperengine-props-<id>.txt` and filled
    automatically the first time a scene/web wallpaper is applied (also available via
    *Load properties*).
- **Sources** — discovered Steam libraries and counts, an *Extra folder* field and *Rescan*.

Disabling the plugin (Nexus toggle or delete) makes the shell call `plugin run disable`: the
renderer process is stopped, pending restarts are cancelled, the wallpaper that was active before
the plugin's one is restored (or Caelestia's default `assets/wallpaper.webp` if nothing was
recorded), and the local `WallpaperVisual.qml` mutes video wallpaper audio while
`storm-wallpaperengine` is in `disabled-plugins`. The previous wallpaper is captured right before
each apply and never points at another Wallpaper Engine project. A renderer is never started twice
(each spawn stops a previous instance first), so audio cannot double up between a scene and a
video wallpaper.

Renderer option and property changes restart the running scene after roughly a second of quiet
(debounced, so dragging a slider restarts once, not per tick); *Apply renderer settings now*
restarts immediately. The renderer PID is kept in
`$XDG_RUNTIME_DIR/storm-wallpaperengine-lwe.pid` so it can be stopped cleanly.

Caelestia's colour scheme for scene/web wallpapers still comes from the project's `preview.jpg`,
not from the live scene — video wallpapers get the palette from their first frame.

## Card actions and shortcut

- Actions on the plugin card: **Apply random wallpaper**, **Add all video wallpapers to the
  Caelestia library**, **Stop scene renderer**.
- Shortcut: `CTRL + SUPER + SHIFT + W` — apply a random WE wallpaper.

Settings live in `~/.local/state/storm-wallpaperengine.conf` (selected wallpaper, search,
library toggle, extra folder, renderer toggle).

## Build and install

```sh
./install.sh          # cargo build --release + install into ~/.config/caelestia/plugins/storm-wallpaperengine
```

The crate is part of the `plugins/` cargo workspace (`plugins/api` is the only dependency, no
crates.io packages needed). Then open Nexus → Plugins and press **Rescan plugins** (or restart the
shell).

## Notes

- Workshop items are downloaded by Steam, not by this plugin: subscribe in Wallpaper Engine, let
  Steam download them, then press *Rescan*. Until then the Workshop folder is empty and the plugin
  will show 0 projects.
- `scene`/`web` projects need Wallpaper Engine's own assets, which `linux-wallpaperengine` finds
  automatically when the game is installed in a standard Steam location.
- Video wallpapers play through Caelestia's own video support (`qt6-multimedia`). Their audio
  track is routed by the local shell fork's `components/widgets/WallpaperVisual.qml`, which follows
  this plugin's `mute`/`volume` state (`~/.local/state/storm-wallpaperengine.conf`); stock Caelestia
  has no audio output for videos. Parallax, mouse interaction and audio reactivity are scene
  features and only work through `linux-wallpaperengine`.
- Colours and text inputs for wallpaper properties are passed through verbatim; colour fields
  expect CSS hex (`#rrggbb`, `#rgb`, `#rrggbbaa`) as `linux-wallpaperengine`'s `ColorBuilder` does.
- After editing the plugin: `./install.sh`, then Nexus → Plugins → *Rescan plugins*.
