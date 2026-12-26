//! StormWallpaperEngine — use Steam Wallpaper Engine wallpapers on the Caelestia Storm desktop.
//!
//!   `info`           -> manifest (capabilities: window, actions, binds)
//!   `window`         -> Nexus settings window: pick / search / apply WE wallpapers, renderer options
//!   `actions`        -> buttons on the plugin card
//!   `binds`          -> one global shortcut: random WE wallpaper
//!   `event <id> <j>` -> a control changed
//!   `run <action>`   -> random / sync / stop-lwe / reconcile / status
//!
//! Video projects (mp4/webm/mkv/...) are handed to `caelestia wallpaper -f`, so the shell plays them
//! natively with its transitions and adaptive colour scheme. Scene and web projects need
//! `linux-wallpaperengine`; when it is installed the plugin launches it with the configured
//! renderer options and per-wallpaper properties, and keeps its PID so the renderer can be
//! restarted or stopped.

mod scan;

use std::env;
use std::fs;
use std::path::{Path, PathBuf};
use std::process::{Command, Stdio};
use std::time::{Duration, SystemTime, UNIX_EPOCH};

use storm_plugin_api as api;

use api::{Action, Bind, Capability, Event, EventValue, Page, Plugin, Row, State, choice};
use scan::{Kind, Project, Scan};

const ID: &str = "storm-wallpaperengine";
const VERSION: &str = env!("CARGO_PKG_VERSION");
const MAX_OPTIONS: usize = 60;
const LIBRARY_SUBDIR: &str = "Wallpaper Engine";

fn plugin() -> Plugin {
    Plugin::new("Storm Wallpaper Engine", VERSION)
        .id(ID)
        .description("Use your Steam Wallpaper Engine wallpapers on the Linux desktop")
        .capabilities([Capability::Window, Capability::Actions, Capability::Binds])
}

// --- settings ---------------------------------------------------------------------------------

struct Settings {
    selected: String,
    search: String,
    library: bool,
    extra_dir: String,
    use_lwe: bool,
    // renderer options (linux-wallpaperengine)
    fps: f64,
    parallax: bool,
    mouse: bool,
    mute: bool,
    volume: f64,
    audio: bool,
    automute: bool,
    hwdec: String,
    pause_fullscreen: bool,
    // navigation / state
    last: String,
    last_id: String,
    // wallpaper handling: what the plugin replaced, and which path it set last
    previous: String,
    plugin_active: bool,
    last_path: String,
}

impl Settings {
    fn load() -> Self {
        let state = State::load(ID);
        let hwdec = state.text("hwdec", "auto");
        let hwdec = match hwdec.as_str() {
            "nvdec-copy" | "no" | "auto" => hwdec,
            _ => "auto".to_string(),
        };
        Self {
            selected: state.text("selected", ""),
            search: state.text("search", ""),
            library: state.bool("library", true),
            extra_dir: state.text("extra_dir", ""),
            use_lwe: state.bool("use_lwe", true),
            fps: state.number("fps", 30.0).clamp(10.0, 120.0),
            parallax: state.bool("parallax", true),
            mouse: state.bool("mouse", true),
            mute: state.bool("mute", true),
            volume: state.number("volume", 15.0).clamp(0.0, 100.0),
            audio: state.bool("audio", true),
            automute: state.bool("automute", true),
            hwdec,
            pause_fullscreen: state.bool("pause_fullscreen", true),
            last: state.text("last", ""),
            last_id: state.text("last_id", ""),
            previous: state.text("previous", ""),
            plugin_active: state.bool("plugin_active", false),
            last_path: state.text("last_path", ""),
        }
    }

    fn save(&self) {
        let mut state = State::load(ID);
        state.set("selected", &self.selected);
        state.set("search", &self.search);
        state.set("library", self.library);
        state.set("extra_dir", &self.extra_dir);
        state.set("use_lwe", self.use_lwe);
        state.set("fps", self.fps);
        state.set("parallax", self.parallax);
        state.set("mouse", self.mouse);
        state.set("mute", self.mute);
        state.set("volume", self.volume);
        state.set("audio", self.audio);
        state.set("automute", self.automute);
        state.set("hwdec", &self.hwdec);
        state.set("pause_fullscreen", self.pause_fullscreen);
        state.set("last", &self.last);
        state.set("last_id", &self.last_id);
        state.set("previous", &self.previous);
        state.set("plugin_active", self.plugin_active);
        state.set("last_path", &self.last_path);
        let _ = state.save();
    }
}

// --- per-wallpaper property overrides ---------------------------------------------------------

#[derive(Clone)]
struct PropOverride {
    project: String,
    name: String,
    value: String,
}

fn props_state() -> State {
    State::load("storm-wallpaperengine-props")
}

fn load_props() -> Vec<PropOverride> {
    props_state()
        .entries()
        .filter_map(|(key, value)| {
            let (project, name) = key.split_once('|')?;
            Some(PropOverride { project: project.to_string(), name: name.to_string(), value: value.to_string() })
        })
        .collect()
}

fn prop_value<'a>(props: &'a [PropOverride], project: &str, name: &str) -> Option<&'a str> {
    props
        .iter()
        .find(|prop| prop.project == project && prop.name == name)
        .map(|prop| prop.value.as_str())
}

fn set_prop(project: &str, name: &str, value: &str) {
    let mut state = props_state();
    state.set(&format!("{project}|{name}"), value);
    let _ = state.save();
}

fn clear_props(project: &str) {
    let mut state = props_state();
    state.remove_prefix(&format!("{project}|"));
    let _ = state.save();
}

// --- linux-wallpaperengine process management -------------------------------------------------

fn lwe_pid_path() -> PathBuf {
    api::runtime_dir().join("storm-wallpaperengine-lwe.pid")
}

fn dirty_path() -> PathBuf {
    api::runtime_dir().join("storm-wallpaperengine-dirty")
}

fn safe_name(id: &str) -> String {
    id.chars().map(|ch| if ch.is_ascii_alphanumeric() || ch == '-' || ch == '_' { ch } else { '_' }).collect()
}

fn props_cache_path(id: &str) -> PathBuf {
    api::runtime_dir().join(format!("storm-wallpaperengine-props-{}.txt", safe_name(id)))
}

/// Mirrors UiPrefs.disabledPlugins: the shell writes one disabled plugin id per line into
/// `$XDG_STATE_HOME/caelestia/disabled-plugins`.
fn plugin_enabled() -> bool {
    let path = api::state_dir().join("caelestia/disabled-plugins");
    match fs::read_to_string(path) {
        Ok(text) => !text.lines().any(|line| line.trim() == ID),
        Err(_) => true,
    }
}

fn process_alive(pid: u32) -> bool {
    fs::read_to_string(format!("/proc/{pid}/cmdline")).map(|text| !text.is_empty()).unwrap_or(false)
}

fn lwe_running() -> bool {
    fs::read_to_string(lwe_pid_path())
        .ok()
        .and_then(|text| text.trim().parse::<u32>().ok())
        .map(process_alive)
        .unwrap_or(false)
}

fn stop_lwe() {
    let path = lwe_pid_path();
    if let Ok(text) = fs::read_to_string(&path) {
        if let Ok(pid) = text.trim().parse::<u32>() {
            if process_alive(pid) {
                // The renderer is started as its own process group, so signal the whole group first
                // and the leader itself as a fallback.
                let _ = Command::new("kill").args(["-TERM", &format!("-{pid}")]).stderr(Stdio::null()).status();
                let _ = Command::new("kill").args(["-TERM", &pid.to_string()]).stderr(Stdio::null()).status();
            }
        }
    }
    let _ = fs::remove_file(path);
}

fn monitors() -> Vec<String> {
    let Ok(output) = Command::new("hyprctl").arg("monitors").output() else { return Vec::new() };
    String::from_utf8_lossy(&output.stdout)
        .lines()
        .filter_map(|line| line.strip_prefix("Monitor "))
        .filter_map(|rest| rest.split_whitespace().next())
        .map(|name| name.trim_end_matches(',').to_string())
        .filter(|name| !name.is_empty())
        .collect()
}

/// Command line for a scene/web project, built from the renderer options and the wallpaper's
/// per-project property overrides.
fn lwe_args(settings: &Settings, project: &Project, props: &[PropOverride]) -> Vec<String> {
    let mut args: Vec<String> = Vec::new();
    args.push("--fps".into());
    args.push(format!("{}", settings.fps.round() as i64));
    if !settings.parallax {
        args.push("--disable-parallax".into());
    }
    if !settings.mouse {
        args.push("--disable-mouse".into());
    }
    if settings.mute {
        args.push("--silent".into());
    } else {
        args.push("--volume".into());
        args.push(format!("{}", settings.volume.round() as i64));
    }
    if !settings.audio {
        args.push("--no-audio-processing".into());
    }
    if !settings.automute {
        args.push("--noautomute".into());
    }
    if settings.hwdec != "auto" {
        args.push("--hwdec".into());
        args.push(settings.hwdec.clone());
    }
    if !settings.pause_fullscreen {
        args.push("--no-fullscreen-pause".into());
    }
    for prop in props.iter().filter(|prop| prop.project == project.id) {
        args.push("--set-property".into());
        args.push(format!("{}={}", prop.name, prop.value));
    }
    args
}

fn spawn_lwe(lwe: &Path, project: &Project, settings: &Settings, props: &[PropOverride]) -> Result<(), String> {
    // Never run two renderers: a stale instance would double both GPU load and audio.
    stop_lwe();

    let mut cmd = Command::new(lwe);
    for arg in lwe_args(settings, project, props) {
        cmd.arg(arg);
    }

    let screens = monitors();
    if screens.is_empty() {
        cmd.arg(&project.dir);
    } else {
        for screen in &screens {
            cmd.arg("--screen-root").arg(screen).arg("--bg").arg(&project.dir);
        }
    }

    cmd.stdin(Stdio::null()).stdout(Stdio::null()).stderr(Stdio::null());
    #[cfg(unix)]
    {
        use std::os::unix::process::CommandExt;
        cmd.process_group(0);
    }

    let child = cmd.spawn().map_err(|e| format!("failed to start linux-wallpaperengine: {e}"))?;
    let _ = fs::write(lwe_pid_path(), child.id().to_string());
    Ok(())
}

/// Runs `linux-wallpaperengine --list-properties` for a project and caches the raw output in the
/// runtime directory, so every window reload does not have to spawn the renderer again.
fn list_properties(lwe: &Path, project: &Project) -> Option<String> {
    let output = Command::new("timeout")
        .arg("8")
        .arg(lwe)
        .arg("--list-properties")
        .arg(&project.dir)
        .output()
        .ok()?;
    let mut text = String::from_utf8_lossy(&output.stdout).to_string();
    if !text.contains(" - ") {
        text.push('\n');
        text.push_str(&String::from_utf8_lossy(&output.stderr));
    }
    let _ = fs::write(props_cache_path(&project.id), &text);
    Some(text)
}

fn cached_properties(id: &str) -> Option<String> {
    fs::read_to_string(props_cache_path(id)).ok()
}

/// Debounced renderer restart: writes the running project's id to a dirty marker and nudges a
/// detached one-shot helper. Sliders fire many events in a row — the helper only acts once the
/// marker has been quiet for ~1 s, so a whole drag causes exactly one restart.
fn schedule_restart(settings: &Settings) {
    if !plugin_enabled() || !lwe_running() || settings.last_id.is_empty() {
        let _ = fs::remove_file(dirty_path());
        return;
    }
    let _ = fs::write(dirty_path(), &settings.last_id);
    let Ok(exe) = env::current_exe() else { return };
    let mut cmd = Command::new("sh");
    cmd.arg("-c").arg("sleep 1; exec \"$0\" run reconcile").arg(exe);
    cmd.stdin(Stdio::null()).stdout(Stdio::null()).stderr(Stdio::null());
    #[cfg(unix)]
    {
        use std::os::unix::process::CommandExt;
        cmd.process_group(0);
    }
    let _ = cmd.spawn();
}

fn reconcile() -> i32 {
    let path = dirty_path();
    let Ok(meta) = fs::metadata(&path) else { return 0 };
    let age = meta.modified().ok().and_then(|time| time.elapsed().ok()).unwrap_or_default();
    if age < Duration::from_millis(650) {
        // A newer change is already scheduled: let its helper do the restart.
        return 0;
    }
    let id = fs::read_to_string(&path).unwrap_or_default().trim().to_string();
    let _ = fs::remove_file(&path);
    if id.is_empty() || !lwe_running() || !plugin_enabled() {
        return 0;
    }
    let settings = Settings::load();
    let scan = scan::scan(&settings.extra_dir);
    let Some(lwe) = scan::find_lwe() else { return 0 };
    let Some(project) = scan
        .projects
        .iter()
        .find(|project| project.id == id && matches!(project.kind, Kind::Scene | Kind::Web))
    else {
        return 0;
    };
    stop_lwe();
    match spawn_lwe(&lwe, project, &settings, &load_props()) {
        Ok(()) => 0,
        Err(error) => {
            eprintln!("{error}");
            1
        }
    }
}

// --- property dump parsing --------------------------------------------------------------------

#[derive(Clone, Copy, PartialEq, Eq)]
enum PropKind {
    Bool,
    Slider,
    Combo,
    Color,
    TextInput,
    Other,
}

struct Prop {
    name: String,
    kind: PropKind,
    text: String,
    value: String,
    min: f64,
    max: f64,
    step: f64,
    options: Vec<(String, String)>,
}

fn parse_props(text: &str) -> Vec<Prop> {
    let mut out: Vec<Prop> = Vec::new();
    let mut current: Option<Prop> = None;

    for raw in text.lines() {
        let line = raw.trim_end_matches('\r');
        if !line.starts_with('\t') && !line.starts_with(' ') && line.contains(" - ") {
            if let Some(prop) = current.take() {
                out.push(prop);
            }
            let (name, kind) = line.split_once(" - ").unwrap();
            let kind = match kind.trim().to_ascii_lowercase().as_str() {
                "boolean" => PropKind::Bool,
                "slider" => PropKind::Slider,
                "combo" | "combolist" => PropKind::Combo,
                "color" => PropKind::Color,
                "textinput" => PropKind::TextInput,
                _ => PropKind::Other,
            };
            current = Some(Prop {
                name: name.trim().to_string(),
                kind,
                text: String::new(),
                value: String::new(),
                min: 0.0,
                max: 1.0,
                step: 0.01,
                options: Vec::new(),
            });
            continue;
        }

        let Some(prop) = current.as_mut() else { continue };

        // combo options are indented twice ("\t\t<key> = <label>")
        if line.starts_with("\t\t") {
            if let Some((key, label)) = line.trim().split_once(" = ") {
                prop.options.push((key.trim().to_string(), label.trim().to_string()));
            }
            continue;
        }

        let trimmed = line.trim();
        if let Some(value) = trimmed.strip_prefix("Text:") {
            prop.text = value.trim().to_string();
        } else if let Some(value) = trimmed.strip_prefix("Min:") {
            if let Ok(parsed) = value.trim().parse::<f64>() {
                prop.min = parsed;
            }
        } else if let Some(value) = trimmed.strip_prefix("Max:") {
            if let Ok(parsed) = value.trim().parse::<f64>() {
                prop.max = parsed;
            }
        } else if let Some(value) = trimmed.strip_prefix("Step:") {
            if let Ok(parsed) = value.trim().parse::<f64>() {
                prop.step = parsed;
            }
        } else if let Some(value) = trimmed.strip_prefix("Value:") {
            prop.value = value.trim().to_string();
        }
    }

    if let Some(prop) = current {
        out.push(prop);
    }
    out
}

fn color_to_hex(value: &str) -> String {
    let numbers: Vec<f64> = value
        .split([' ', ','])
        .filter_map(|part| part.trim().parse::<f64>().ok())
        .collect();
    if numbers.len() < 3 {
        return value.to_string();
    }
    let component = |v: f64| (v.clamp(0.0, 1.0) * 255.0).round() as u8;
    format!("#{:02x}{:02x}{:02x}", component(numbers[0]), component(numbers[1]), component(numbers[2]))
}

fn prop_label(prop: &Prop) -> String {
    if prop.text.is_empty() || prop.text == prop.name {
        prop.name.clone()
    } else {
        prop.text.clone()
    }
}

fn slider_decimals(step: f64) -> u8 {
    if step >= 1.0 {
        0
    } else if step >= 0.1 {
        1
    } else {
        2
    }
}

// --- applying wallpapers ------------------------------------------------------------------------

fn caelestia_set(path: &Path) -> Result<(), String> {
    let output = Command::new("caelestia")
        .arg("wallpaper")
        .arg("-f")
        .arg(path)
        .output()
        .map_err(|e| format!("failed to run caelestia: {e}"))?;

    if output.status.success() {
        return Ok(());
    }

    let stderr = String::from_utf8_lossy(&output.stderr).trim().to_string();
    Err(if stderr.is_empty() { "caelestia wallpaper failed".into() } else { stderr })
}

/// `file://` URL with percent-encoded bytes, safe for QML `Image.source` even with spaces/CJK.
fn file_url(path: &Path) -> String {
    let raw = path.to_string_lossy();
    let mut out = String::from("file://");
    for byte in raw.bytes() {
        if byte.is_ascii_alphanumeric() || matches!(byte, b'/' | b'-' | b'_' | b'.' | b'~') {
            out.push(byte as char);
        } else {
            out.push_str(&format!("%{byte:02X}"));
        }
    }
    out
}

fn slug(text: &str) -> String {
    let mut out = String::new();
    for ch in text.chars() {
        if ch.is_alphanumeric() || ch == ' ' || ch == '-' || ch == '_' {
            out.push(ch);
        } else {
            out.push('_');
        }
        if out.chars().count() >= 80 {
            break;
        }
    }
    let trimmed = out.trim().to_string();
    if trimmed.is_empty() { "wallpaper".into() } else { trimmed }
}

/// Symlinks a video project into `~/Pictures/Wallpapers/Wallpaper Engine/` so it shows up in
/// Caelestia's own wallpaper picker and launcher, not only in this plugin.
fn link_video(project: &Project, file: &Path) -> Result<PathBuf, String> {
    let ext = file.extension().and_then(|e| e.to_str()).unwrap_or("mp4");
    let dir = scan::pictures_dir().join("Wallpapers").join(LIBRARY_SUBDIR);
    fs::create_dir_all(&dir).map_err(|e| format!("{}: {e}", dir.display()))?;
    let link = dir.join(format!("{} - {}.{}", project.id, slug(&project.title), ext));
    let target = fs::canonicalize(file).map_err(|e| format!("{}: {e}", file.display()))?;
    let _ = fs::remove_file(&link);
    std::os::unix::fs::symlink(&target, &link).map_err(|e| format!("{}: {e}", link.display()))?;
    Ok(link)
}

fn apply_project(project: &Project, settings: &Settings, lwe: Option<&PathBuf>) -> Result<String, String> {
    match project.kind {
        Kind::Video => {
            let file = project.file.as_ref().ok_or_else(|| format!("{} has no playable video file", project.title))?;
            stop_lwe();
            caelestia_set(file)?;
            let mut message = format!("Applied {}", project.title);
            if settings.library {
                match link_video(project, file) {
                    Ok(_) => message.push_str(" · added to the Caelestia wallpaper library"),
                    Err(error) => message.push_str(&format!(" · library link failed: {error}")),
                }
            }
            Ok(message)
        }
        Kind::Scene | Kind::Web => {
            if !settings.use_lwe {
                return Err("Scene/web wallpapers need linux-wallpaperengine — enable it on the Renderer page".into());
            }
            let lwe = lwe.ok_or_else(|| "Scene/web wallpapers need linux-wallpaperengine (yay -S linux-wallpaperengine-git)".to_string())?;
            if let Some(preview) = &project.preview {
                // Gives the shell a still frame and a matching colour scheme behind the renderer.
                let _ = caelestia_set(preview);
            }
            stop_lwe();
            if cached_properties(&project.id).is_none() {
                // Populate the Properties page right away, so it is there after the first apply.
                let _ = list_properties(lwe, project);
            }
            spawn_lwe(lwe, project, settings, &load_props())?;
            Ok(format!("Rendering {} with linux-wallpaperengine", project.title))
        }
        Kind::Other => Err(format!("{} is not supported on Linux (application/preset project)", project.title)),
    }
}

fn current_wallpaper_path() -> Option<String> {
    let path = api::state_dir().join("caelestia/wallpaper/path.txt");
    fs::read_to_string(path).ok().map(|text| text.trim().to_string()).filter(|text| !text.is_empty())
}

/// True when the wallpaper comes from one of the Wallpaper Engine folders the plugin manages.
fn is_we_wallpaper(path: &str, scan: &Scan) -> bool {
    scan.sources.iter().any(|source| path.starts_with(&source.path))
}

/// Static Caelestia wallpaper used when there is nothing to restore.
fn fallback_wallpaper() -> Option<PathBuf> {
    [
        api::config_dir().join("quickshell/caelestia/assets/wallpaper.webp"),
        PathBuf::from("/etc/xdg/quickshell/caelestia/assets/wallpaper.webp"),
    ]
    .into_iter()
    .find(|path| path.is_file())
}

/// Remembers the wallpaper that was active before the plugin applied its own, so disabling the
/// plugin can put it back. A Wallpaper Engine wallpaper is never remembered as "previous" —
/// otherwise disabling would just restore another live wallpaper.
fn capture_previous(settings: &mut Settings, scan: &Scan) {
    let Some(current) = current_wallpaper_path() else { return };
    if current == settings.last_path {
        return;
    }
    if is_we_wallpaper(&current, scan) {
        return;
    }
    settings.previous = current;
}

fn apply_by_id(id: &str, settings: &mut Settings, scan: &Scan, lwe: Option<&PathBuf>) -> Result<String, String> {
    let project = scan
        .projects
        .iter()
        .find(|project| project.id == id)
        .ok_or_else(|| format!("wallpaper {id} not found"))?;

    capture_previous(settings, scan);
    match apply_project(project, settings, lwe) {
        Ok(message) => {
            settings.selected = project.id.clone();
            settings.last = project.title.clone();
            settings.last_id = if matches!(project.kind, Kind::Scene | Kind::Web) { project.id.clone() } else { String::new() };
            settings.plugin_active = true;
            settings.last_path = match project.kind {
                Kind::Video => project.file.as_ref().map(|path| path.display().to_string()).unwrap_or_default(),
                Kind::Scene | Kind::Web => project.preview.as_ref().map(|path| path.display().to_string()).unwrap_or_default(),
                Kind::Other => String::new(),
            };
            settings.save();
            let _ = fs::remove_file(dirty_path());
            Ok(message)
        }
        Err(error) => {
            settings.selected = project.id.clone();
            settings.save();
            Err(error)
        }
    }
}

fn random_seed() -> u64 {
    let nanos = SystemTime::now().duration_since(UNIX_EPOCH).map(|d| d.as_nanos() as u64).unwrap_or(1);
    nanos ^ ((std::process::id() as u64) << 32) ^ 0x9e3779b97f4a7c15
}

fn random_index(len: usize, skip: Option<usize>) -> usize {
    let mut seed = random_seed();
    if seed == 0 {
        seed = 1;
    }
    if len <= 1 {
        return 0;
    }
    for _ in 0..16 {
        seed ^= seed << 13;
        seed ^= seed >> 7;
        seed ^= seed << 17;
        let index = (seed % len as u64) as usize;
        if Some(index) != skip {
            return index;
        }
    }
    (skip.unwrap_or(0) + 1) % len
}

fn apply_random(settings: &mut Settings, scan: &Scan, lwe: Option<&PathBuf>) -> Result<String, String> {
    let playable: Vec<&Project> = scan.projects.iter().filter(|project| project.playable(lwe.is_some())).collect();
    if playable.is_empty() {
        return Err("No playable Wallpaper Engine wallpapers found".into());
    }
    let current = playable.iter().position(|project| project.id == settings.selected || project.title == settings.last);
    let index = random_index(playable.len(), current);
    let project = playable[index];
    apply_by_id(&project.id, settings, scan, lwe)
}

fn sync_library(scan: &Scan) -> String {
    let mut linked = 0usize;
    let mut failed = 0usize;
    for project in &scan.projects {
        if project.kind != Kind::Video {
            continue;
        }
        let Some(file) = &project.file else { continue };
        match link_video(project, file) {
            Ok(_) => linked += 1,
            Err(_) => failed += 1,
        }
    }
    if failed > 0 {
        format!("Linked {linked} video wallpapers into the Caelestia library ({failed} failed)")
    } else {
        format!("Linked {linked} video wallpapers into the Caelestia library")
    }
}

/// Restarts the currently rendered scene/web wallpaper with fresh options and properties.
fn restart_renderer(settings: &Settings, scan: &Scan, lwe: Option<&PathBuf>, id: &str) -> Result<(), String> {
    let lwe = lwe.ok_or_else(|| "linux-wallpaperengine is not installed".to_string())?;
    let project = scan
        .projects
        .iter()
        .find(|project| project.id == id && matches!(project.kind, Kind::Scene | Kind::Web))
        .ok_or_else(|| "No scene/web wallpaper to restart".to_string())?;
    stop_lwe();
    spawn_lwe(lwe, project, settings, &load_props())
}

// --- window -----------------------------------------------------------------------------------

fn window(scan: &Scan, lwe: Option<&PathBuf>, settings: &Settings) -> String {
    let projects = &scan.projects;
    let lwe_available = lwe.is_some();

    let video_count = projects.iter().filter(|p| p.kind == Kind::Video && p.file.is_some()).count();
    let scene_count = projects.iter().filter(|p| p.kind == Kind::Scene).count();
    let web_count = projects.iter().filter(|p| p.kind == Kind::Web).count();
    let other_count = projects.iter().filter(|p| p.kind == Kind::Other).count();

    let playable: Vec<&Project> = projects.iter().filter(|project| project.playable(lwe_available)).collect();
    let query = settings.search.trim().to_lowercase();
    let filtered: Vec<&Project> = playable
        .iter()
        .copied()
        .filter(|project| {
            query.is_empty()
                || project.title.to_lowercase().contains(&query)
                || project.id.to_lowercase().contains(&query)
        })
        .collect();
    let shown: Vec<&Project> = filtered.iter().copied().take(MAX_OPTIONS).collect();

    let total_text = format!("{} project(s) found", projects.len());
    let types_text = format!("{video_count} video · {scene_count} scene · {web_count} web · {other_count} other");
    let lwe_text = match lwe {
        Some(path) => format!("Available: {}", path.display()),
        None => "Not installed — scene/web wallpapers appear once you install it (yay -S linux-wallpaperengine-git)".into(),
    };
    let current_text = if settings.last.is_empty() {
        "Nothing applied yet".to_string()
    } else {
        settings.last.clone()
    };
    let search_placeholder = "Filter by title or Workshop id";
    let more_text = if filtered.len() > shown.len() {
        format!("Showing {} of {} — refine the search to see the rest", shown.len(), filtered.len())
    } else {
        String::new()
    };
    let empty_text = "No playable wallpapers match. Download Workshop items in Steam, or point the extra folder below at a Wallpaper Engine library.";
    let no_projects_text = "No Wallpaper Engine projects found yet. Subscribe to Workshop items in Steam (they download into steamapps/workshop/content/431960) or copy your Windows wallpaper_engine/projects folder and set it as the extra folder on the Sources page.";
    let hidden_scene = scene_count + web_count;
    let lwe_hint_text = if hidden_scene > 0 && !lwe_available {
        format!("{hidden_scene} scene/web wallpaper(s) are hidden: install linux-wallpaperengine (yay -S linux-wallpaperengine-git) to render them.")
    } else if hidden_scene > 0 && !settings.use_lwe {
        format!("{hidden_scene} scene/web wallpaper(s) are hidden: linux-wallpaperengine is turned off on the Renderer page.")
    } else {
        String::new()
    };

    let thumb_images: Vec<String> = shown
        .iter()
        .map(|project| project.thumbnail().map(|path| file_url(&path)).unwrap_or_default())
        .collect();
    let thumbs: Vec<api::Thumb<'_>> = shown
        .iter()
        .zip(thumb_images.iter())
        .map(|(project, image)| api::thumb_badge(project.id.as_str(), project.title.as_str(), image.as_str(), project.kind.label()))
        .collect();

    let mut wallpaper_rows: Vec<Row<'_>> = Vec::new();
    wallpaper_rows.push(Row::section("Wallpaper Engine"));
    wallpaper_rows.push(Row::info("Library", &total_text));
    wallpaper_rows.push(Row::info("Types", &types_text));
    wallpaper_rows.push(Row::Info { label: "Current", subtext: "Applied by this plugin", value: &current_text });

    if projects.is_empty() {
        wallpaper_rows.push(Row::text(&no_projects_text));
    }

    wallpaper_rows.push(Row::TextField {
        id: "search",
        label: "Search",
        value: &settings.search,
        placeholder: search_placeholder,
    });

    if !thumbs.is_empty() {
        wallpaper_rows.push(Row::Gallery {
            id: "wallpaper",
            label: "Pick a wallpaper (click a preview to apply)",
            value: &settings.selected,
            options: &thumbs,
        });
    }
    if !more_text.is_empty() {
        wallpaper_rows.push(Row::text(&more_text));
    }
    if filtered.is_empty() && !projects.is_empty() {
        wallpaper_rows.push(Row::text(&empty_text));
    }
    if !lwe_hint_text.is_empty() {
        wallpaper_rows.push(Row::text(&lwe_hint_text));
    }

    wallpaper_rows.push(Row::section("Actions"));
    wallpaper_rows.push(Row::Button {
        id: "apply",
        label: "Apply selected",
        subtext: "Uses the highlighted wallpaper above",
        icon: "wallpaper",
    });
    wallpaper_rows.push(Row::Button {
        id: "random",
        label: "Random wallpaper",
        subtext: "A random playable Wallpaper Engine project",
        icon: "shuffle",
    });
    wallpaper_rows.push(Row::Toggle {
        id: "library",
        label: "Add videos to the Caelestia wallpaper library",
        subtext: "Symlinks them into Pictures/Wallpapers/Wallpaper Engine so the normal picker lists them",
        value: settings.library,
    });
    wallpaper_rows.push(Row::Button {
        id: "library_all",
        label: "Link all video wallpapers into the library",
        subtext: "Makes every video project available in Nexus → Wallpapers and the launcher",
        icon: "playlist_add",
    });

    // --- Renderer page (linux-wallpaperengine options + per-wallpaper properties) ----------------
    let hwdec_options = [choice("auto", "Auto"), choice("nvdec-copy", "NVDEC copy"), choice("no", "Off (CPU)")];

    let fps_warning = if lwe_running() {
        "Renderer is running — option changes restart it roughly a second after you stop adjusting"
    } else {
        "Used the next time a scene or web wallpaper is started"
    };

    let mut renderer_rows: Vec<Row<'_>> = Vec::new();
    renderer_rows.push(Row::section("linux-wallpaperengine"));
    renderer_rows.push(Row::info("Status", &lwe_text));
    renderer_rows.push(Row::Toggle {
        id: "use_lwe",
        label: "Use linux-wallpaperengine for scene and web wallpapers",
        subtext: "Video wallpapers always play natively through caelestia wallpaper",
        value: settings.use_lwe,
    });
    renderer_rows.push(Row::text(fps_warning));
    renderer_rows.push(Row::section("Performance"));
    renderer_rows.push(Row::Slider {
        id: "fps",
        label: "FPS limit",
        min: Some(10.0),
        max: Some(120.0),
        value: settings.fps,
        decimals: Some(0),
    });
    renderer_rows.push(Row::Choice {
        id: "hwdec",
        label: "Hardware decoding (libmpv, for video inside scenes)",
        value: &settings.hwdec,
        options: &hwdec_options,
    });
    renderer_rows.push(Row::Toggle {
        id: "pause_fullscreen",
        label: "Pause while a fullscreen app is open",
        subtext: "Stops rendering to save GPU while gaming or watching a fullscreen video",
        value: settings.pause_fullscreen,
    });
    renderer_rows.push(Row::section("Interaction & audio"));
    renderer_rows.push(Row::Toggle {
        id: "parallax",
        label: "Mouse parallax",
        subtext: "Scenes shift with the cursor; disable for a calmer desktop",
        value: settings.parallax,
    });
    renderer_rows.push(Row::Toggle {
        id: "mouse",
        label: "Mouse interaction",
        subtext: "Click / hover effects some wallpapers react to",
        value: settings.mouse,
    });
    renderer_rows.push(Row::Toggle {
        id: "mute",
        label: "Mute wallpaper audio",
        subtext: "Silences scene/web renderer audio and video wallpaper audio; audio-reactive visuals keep working",
        value: settings.mute,
    });
    if !settings.mute {
        renderer_rows.push(Row::Slider {
            id: "volume",
            label: "Wallpaper volume",
            min: Some(0.0),
            max: Some(100.0),
            value: settings.volume,
            decimals: Some(0),
        });
    }
    renderer_rows.push(Row::Toggle {
        id: "audio",
        label: "Audio-reactive visuals",
        subtext: "Lets scenes with visualisers react to playing audio (PulseAudio)",
        value: settings.audio,
    });
    renderer_rows.push(Row::Toggle {
        id: "automute",
        label: "Auto-mute while other apps play sound",
        subtext: "linux-wallpaperengine's default; turn off to keep wallpaper audio playing alongside music/videos",
        value: settings.automute,
    });
    renderer_rows.push(Row::Button {
        id: "restart_lwe",
        label: "Apply renderer settings now",
        subtext: "Restarts the running scene wallpaper with the options above",
        icon: "restart_alt",
    });
    renderer_rows.push(Row::Button {
        id: "stop_lwe",
        label: "Stop scene renderer",
        subtext: "Kills the running linux-wallpaperengine instance",
        icon: "stop_circle",
    });

    // Properties of the selected scene/web wallpaper
    let selected = projects.iter().find(|project| project.id == settings.selected);
    let prop_project = selected.filter(|project| matches!(project.kind, Kind::Scene | Kind::Web));
    let overrides = load_props();
    let cached = prop_project.and_then(|project| cached_properties(&project.id));
    let parsed_props: Vec<Prop> = cached.as_deref().map(parse_props).unwrap_or_default();

    // Owned strings for the dynamically generated property rows, kept alive until the JSON is built.
    let prop_header = match prop_project {
        Some(project) => format!("Properties — {}", project.title),
        None => String::new(),
    };
    let prop_help = "Pick a scene or web wallpaper on the Wallpapers page to configure its properties.";
    let no_props_text = "This wallpaper exposes no configurable properties.";
    let no_cache_text = "linux-wallpaperengine can list the wallpaper's own settings (rain, bloom, clock, colours, …). Load them to tweak this wallpaper here.";
    let has_overrides = prop_project.map(|project| overrides.iter().any(|o| o.project == project.id)).unwrap_or(false);

    let prop_labels: Vec<String> = parsed_props.iter().map(prop_label).collect();
    let prop_ids: Vec<String> = parsed_props.iter().map(|prop| format!("prop:{}", prop.name)).collect();
    let prop_subs: Vec<String> = parsed_props.iter().map(|prop| prop.name.clone()).collect();
    let prop_slider_values: Vec<f64> = parsed_props
        .iter()
        .map(|prop| {
            prop_project
                .and_then(|project| prop_value(&overrides, &project.id, &prop.name))
                .and_then(|value| value.parse::<f64>().ok())
                .unwrap_or_else(|| prop.value.parse::<f64>().unwrap_or(prop.min))
        })
        .collect();
    let prop_toggle_values: Vec<bool> = parsed_props
        .iter()
        .map(|prop| match prop_project.and_then(|project| prop_value(&overrides, &project.id, &prop.name)) {
            Some(value) => matches!(value, "1" | "true" | "True"),
            None => matches!(prop.value.as_str(), "1" | "true" | "True"),
        })
        .collect();
    let prop_text_values: Vec<String> = parsed_props
        .iter()
        .map(|prop| {
            if let Some(value) = prop_project.and_then(|project| prop_value(&overrides, &project.id, &prop.name)) {
                return value.to_string();
            }
            if prop.kind == PropKind::Color {
                color_to_hex(&prop.value)
            } else {
                prop.value.clone()
            }
        })
        .collect();
    let combo_option_texts: Vec<Vec<String>> = parsed_props
        .iter()
        .map(|prop| prop.options.iter().map(|(key, label)| format!("{label} ({key})")).collect())
        .collect();
    let combo_options: Vec<Vec<api::Choice<'_>>> = parsed_props
        .iter()
        .zip(combo_option_texts.iter())
        .map(|(prop, texts)| {
            prop.options
                .iter()
                .zip(texts.iter())
                .map(|((key, _), text)| choice(key.as_str(), text.as_str()))
                .collect()
        })
        .collect();
    let combo_values: Vec<String> = parsed_props
        .iter()
        .map(|prop| {
            if let Some(value) = prop_project.and_then(|project| prop_value(&overrides, &project.id, &prop.name)) {
                return value.to_string();
            }
            if prop.options.iter().any(|(key, _)| *key == prop.value) {
                prop.value.clone()
            } else {
                prop.options
                    .iter()
                    .find(|(_, label)| *label == prop.value)
                    .map(|(key, _)| key.clone())
                    .unwrap_or_else(|| prop.options.first().map(|(key, _)| key.clone()).unwrap_or_default())
            }
        })
        .collect();

    let mut prop_rows: Vec<Row<'_>> = Vec::new();
    if prop_project.is_some() {
        prop_rows.push(Row::section(&prop_header));
        match &cached {
            None => {
                prop_rows.push(Row::text(no_cache_text));
                prop_rows.push(Row::Button {
                    id: "load_props",
                    label: "Load properties",
                    subtext: "Asks linux-wallpaperengine for this wallpaper's settings",
                    icon: "tune",
                });
            }
            Some(_) if parsed_props.is_empty() => prop_rows.push(Row::text(no_props_text)),
            Some(_) => {
                for (index, prop) in parsed_props.iter().enumerate() {
                    match prop.kind {
                        PropKind::Bool => prop_rows.push(Row::Toggle {
                            id: &prop_ids[index],
                            label: &prop_labels[index],
                            subtext: &prop_subs[index],
                            value: prop_toggle_values[index],
                        }),
                        PropKind::Slider => prop_rows.push(Row::Slider {
                            id: &prop_ids[index],
                            label: &prop_labels[index],
                            min: Some(prop.min),
                            max: Some(if prop.max > prop.min { prop.max } else { prop.min + 1.0 }),
                            value: prop_slider_values[index],
                            decimals: Some(slider_decimals(prop.step)),
                        }),
                        PropKind::Combo => {
                            if !combo_options[index].is_empty() {
                                prop_rows.push(Row::Choice {
                                    id: &prop_ids[index],
                                    label: &prop_labels[index],
                                    value: &combo_values[index],
                                    options: &combo_options[index],
                                });
                            }
                        }
                        PropKind::Color => prop_rows.push(Row::TextField {
                            id: &prop_ids[index],
                            label: &prop_labels[index],
                            value: &prop_text_values[index],
                            placeholder: "#rrggbb",
                        }),
                        PropKind::TextInput => prop_rows.push(Row::TextField {
                            id: &prop_ids[index],
                            label: &prop_labels[index],
                            value: &prop_text_values[index],
                            placeholder: &prop_subs[index],
                        }),
                        PropKind::Other => {}
                    }
                }
                prop_rows.push(Row::Button {
                    id: "load_props",
                    label: "Reload properties",
                    subtext: "Re-reads the settings list from linux-wallpaperengine",
                    icon: "refresh",
                });
                if has_overrides {
                    prop_rows.push(Row::Button {
                        id: "reset_props",
                        label: "Reset properties to defaults",
                        subtext: "Removes every override for this wallpaper",
                        icon: "restart_alt",
                    });
                }
            }
        }
    } else if lwe_available {
        prop_rows.push(Row::text(prop_help));
    }

    renderer_rows.extend(prop_rows);

    // --- Sources page --------------------------------------------------------------------------
    let source_labels: Vec<String> = scan.sources.iter().map(|source| format!("{} — {}", source.label, source.path)).collect();
    let source_counts: Vec<String> = scan.sources.iter().map(|source| format!("{} project(s)", source.count)).collect();
    let extra_placeholder = "~/path/to/wallpaper_engine/projects";

    let mut source_rows: Vec<Row<'_>> = Vec::new();
    source_rows.push(Row::section("Steam libraries"));
    if source_labels.is_empty() {
        source_rows.push(Row::text("No Steam libraries found in the usual places (~/.local/share/Steam, ~/.steam/steam, flatpak, snap)."));
    }
    for (index, label) in source_labels.iter().enumerate() {
        source_rows.push(Row::Info { label, subtext: "", value: &source_counts[index] });
    }
    source_rows.push(Row::TextField {
        id: "extra_dir",
        label: "Extra folder",
        value: &settings.extra_dir,
        placeholder: extra_placeholder,
    });
    source_rows.push(Row::Button {
        id: "rescan",
        label: "Rescan",
        subtext: "Look for newly downloaded wallpapers",
        icon: "refresh",
    });
    source_rows.push(Row::section("How it works"));
    source_rows.push(Row::text(
        "Video projects (mp4/webm/mkv/mov/avi) are applied natively with `caelestia wallpaper -f`: the shell plays them with its wallpaper transitions and adapts the colour scheme to the first frame; the local WallpaperVisual component also plays the video's audio track using the mute/volume setting below. Scene and web projects are rendered by linux-wallpaperengine; its preview image is used for colours while it runs. Renderer options and per-wallpaper properties live on the Renderer page, and are passed as linux-wallpaperengine flags (--fps, --disable-parallax, --disable-mouse, --silent/--volume, --no-audio-processing, --hwdec, --no-fullscreen-pause, --set-property). The preview is also what you see if the renderer is missing, so nothing breaks.",
    ));

    api::Window::new("Wallpaper Engine")
        .icon("wallpaper")
        .size(640.0, 700.0)
        .pages(vec![
            Page::new("wallpapers", "Wallpapers").rows(wallpaper_rows),
            Page::new("renderer", "Renderer").rows(renderer_rows),
            Page::new("sources", "Sources").rows(source_rows),
        ])
        .json()
}

// --- commands ---------------------------------------------------------------------------------

fn run(action: &str, target: Option<&str>) -> i32 {
    let mut settings = Settings::load();
    let scan = scan::scan(&settings.extra_dir);
    let lwe = scan::find_lwe();

    match action {
        "random" => match apply_random(&mut settings, &scan, lwe.as_ref()) {
            Ok(message) => {
                println!("{message}");
                0
            }
            Err(error) => {
                eprintln!("{error}");
                1
            }
        },
        "bind" => match target {
            Some("random") | None => run("random", None),
            Some(other) => {
                eprintln!("unknown bind: {other}");
                1
            }
        },
        "sync" => {
            println!("{}", sync_library(&scan));
            0
        }
        "stop-lwe" => {
            stop_lwe();
            println!("Scene renderer stopped");
            0
        }
        "disable" => {
            // Called by the shell when the plugin is switched off or removed: drop every detached
            // resource this plugin owns (renderer process, pending restarts) and put the wallpaper
            // that was there before back, so the live wallpaper does not keep running unmanaged.
            stop_lwe();
            let _ = fs::remove_file(dirty_path());

            let current = current_wallpaper_path().unwrap_or_default();
            // Also catches a wallpaper applied by an older plugin version that did not record
            // `plugin_active`/`last_path` yet: any WE wallpaper on screen belongs to this plugin.
            let ours = (!settings.last_path.is_empty() && current == settings.last_path)
                || is_we_wallpaper(&current, &scan);
            if ours {
                let previous = PathBuf::from(&settings.previous);
                let target = if !settings.previous.is_empty() && previous.is_file() {
                    Some(previous)
                } else {
                    fallback_wallpaper()
                };
                if let Some(target) = target {
                    let _ = caelestia_set(&target);
                }
            }
            if ours || settings.plugin_active {
                settings.plugin_active = false;
                settings.last = String::new();
                settings.last_id = String::new();
                settings.last_path = String::new();
                settings.save();
            }
            0
        }
        "reconcile" => reconcile(),
        "status" => {
            let playable = scan.projects.iter().filter(|p| p.playable(lwe.is_some())).count();
            println!(
                "{} project(s), {} playable, current: {} (renderer {})",
                scan.projects.len(),
                playable,
                if settings.last.is_empty() { "none" } else { &settings.last },
                if lwe_running() { "running" } else { "stopped" }
            );
            0
        }
        _ => {
            eprintln!("unknown action: {action}");
            1
        }
    }
}

fn handle_renderer_option(control: &str, value: &EventValue, settings: &mut Settings) -> bool {
    match control {
        "fps" => settings.fps = value.as_f64().clamp(10.0, 120.0),
        "parallax" => settings.parallax = value.as_bool(),
        "mouse" => settings.mouse = value.as_bool(),
        "mute" => settings.mute = value.as_bool(),
        "volume" => settings.volume = value.as_f64().clamp(0.0, 100.0),
        "audio" => settings.audio = value.as_bool(),
        "automute" => settings.automute = value.as_bool(),
        "hwdec" => {
            let text = value.as_text();
            settings.hwdec = if matches!(text.as_str(), "auto" | "nvdec-copy" | "no") { text } else { "auto".into() };
        }
        "pause_fullscreen" => settings.pause_fullscreen = value.as_bool(),
        _ => return false,
    }
    true
}

fn apply_event(event: &Event) -> Result<Option<String>, String> {
    let mut settings = Settings::load();
    let control = event.control.as_str();

    if let Some(name) = control.strip_prefix("prop:") {
        let scan = scan::scan(&settings.extra_dir);
        let project = scan
            .projects
            .iter()
            .find(|project| project.id == settings.selected && matches!(project.kind, Kind::Scene | Kind::Web))
            .ok_or_else(|| "Select a scene or web wallpaper first".to_string())?;
        set_prop(&project.id, name, &event.value.as_text());
        schedule_restart(&settings);
        return Ok(None);
    }

    if handle_renderer_option(control, &event.value, &mut settings) {
        settings.save();
        schedule_restart(&settings);
        return Ok(None);
    }

    match control {
        "search" => {
            settings.search = event.value.as_text();
            settings.save();
            Ok(None)
        }
        "extra_dir" => {
            settings.extra_dir = event.value.as_text();
            settings.save();
            Ok(Some("Re-scanning wallpaper folders".into()))
        }
        "library" => {
            settings.library = event.value.as_bool();
            settings.save();
            Ok(None)
        }
        "use_lwe" => {
            settings.use_lwe = event.value.as_bool();
            settings.save();
            if !settings.use_lwe {
                stop_lwe();
            }
            Ok(None)
        }
        "wallpaper" | "apply" => {
            let id = if control == "apply" {
                settings.selected.clone()
            } else {
                settings.selected = event.value.as_text();
                settings.selected.clone()
            };
            if id.is_empty() {
                return Err("Pick a wallpaper first".into());
            }
            let scan = scan::scan(&settings.extra_dir);
            let lwe = scan::find_lwe();
            apply_by_id(&id, &mut settings, &scan, lwe.as_ref()).map(Some)
        }
        "random" => {
            let scan = scan::scan(&settings.extra_dir);
            let lwe = scan::find_lwe();
            apply_random(&mut settings, &scan, lwe.as_ref()).map(Some)
        }
        "library_all" => {
            let scan = scan::scan(&settings.extra_dir);
            Ok(Some(sync_library(&scan)))
        }
        "restart_lwe" => {
            let scan = scan::scan(&settings.extra_dir);
            let lwe = scan::find_lwe();
            let id = if !settings.last_id.is_empty() { settings.last_id.clone() } else { settings.selected.clone() };
            restart_renderer(&settings, &scan, lwe.as_ref(), &id)?;
            let _ = fs::remove_file(dirty_path());
            Ok(Some("Scene renderer restarted".into()))
        }
        "load_props" => {
            let scan = scan::scan(&settings.extra_dir);
            let lwe = scan::find_lwe().ok_or_else(|| "linux-wallpaperengine is not installed".to_string())?;
            let project = scan
                .projects
                .iter()
                .find(|project| project.id == settings.selected && matches!(project.kind, Kind::Scene | Kind::Web))
                .ok_or_else(|| "Select a scene or web wallpaper first".to_string())?;
            let text = list_properties(&lwe, project).ok_or_else(|| "Failed to read properties".to_string())?;
            let count = parse_props(&text).len();
            Ok(Some(format!("Loaded {count} propert{} for {}", if count == 1 { "y" } else { "ies" }, project.title)))
        }
        "reset_props" => {
            let scan = scan::scan(&settings.extra_dir);
            let project = scan
                .projects
                .iter()
                .find(|project| project.id == settings.selected && matches!(project.kind, Kind::Scene | Kind::Web))
                .ok_or_else(|| "Select a scene or web wallpaper first".to_string())?;
            clear_props(&project.id);
            schedule_restart(&settings);
            Ok(Some("Wallpaper properties reset to defaults".into()))
        }
        "stop_lwe" => {
            stop_lwe();
            Ok(Some("Scene renderer stopped".into()))
        }
        "rescan" => Ok(Some("Rescanned wallpaper folders".into())),
        other => Err(format!("unknown control: {other}")),
    }
}

fn emit_event_result(result: Result<Option<String>, String>) -> i32 {
    match result {
        Ok(Some(message)) => {
            println!("{message}");
            0
        }
        Ok(None) => 0,
        Err(error) => {
            eprintln!("{error}");
            1
        }
    }
}

fn main() -> std::process::ExitCode {
    let args: Vec<String> = env::args().collect();
    let command = args.get(1).map(String::as_str).unwrap_or("");

    let code = match command {
        "info" => {
            println!("{}", plugin().info());
            0
        }
        "schemes" => {
            println!("[]");
            0
        }
        "actions" => {
            println!(
                "{}",
                api::actions(&[
                    Action::new("random", "Apply random wallpaper"),
                    Action::new("sync", "Add all video wallpapers to the Caelestia library"),
                    Action::new("stop-lwe", "Stop scene renderer"),
                ])
            );
            0
        }
        "binds" => {
            println!(
                "{}",
                api::binds(&[Bind::new("random", "CTRL + SUPER + SHIFT + W").description("Random Wallpaper Engine wallpaper")])
            );
            0
        }
        "window" => {
            let settings = Settings::load();
            let scan = scan::scan(&settings.extra_dir);
            let lwe = scan::find_lwe();
            println!("{}", window(&scan, lwe.as_ref(), &settings));
            0
        }
        "event" => {
            let event_args: Vec<String> = args.iter().skip(2).cloned().collect();
            match Event::parse(&event_args) {
                Some(event) => emit_event_result(apply_event(&event)),
                None => {
                    eprintln!("event: missing control");
                    1
                }
            }
        }
        "run" => {
            let action = args.get(2).map(String::as_str).unwrap_or("");
            let target = args.get(3).map(String::as_str);
            run(action, target)
        }
        "widgets" => {
            println!("[]");
            0
        }
        "effects" => {
            println!("{}", api::effects(&[]));
            0
        }
        _ => {
            eprintln!("usage: {ID} <info|window|actions|binds|event|run|status>");
            1
        }
    };

    std::process::ExitCode::from(code.clamp(0, 255) as u8)
}
