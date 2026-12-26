//! Finds Wallpaper Engine projects in every Steam library on the machine (plus an optional extra folder).

use std::collections::HashSet;
use std::fs;
use std::path::{Path, PathBuf};

use storm_plugin_api::Json;

pub const VIDEO_EXTS: [&str; 5] = ["mp4", "mkv", "webm", "mov", "avi"];

#[derive(Clone, Copy, PartialEq, Eq)]
pub enum Kind {
    Video,
    Scene,
    Web,
    Other,
}

impl Kind {
    pub fn label(self) -> &'static str {
        match self {
            Kind::Video => "video",
            Kind::Scene => "scene",
            Kind::Web => "web",
            Kind::Other => "other",
        }
    }
}

pub struct Project {
    pub id: String,
    pub title: String,
    pub kind: Kind,
    pub dir: PathBuf,
    /// Video file for `Kind::Video`.
    pub file: Option<PathBuf>,
    pub preview: Option<PathBuf>,
}

impl Project {
    /// Still image for the picker grid: static jpg/png previews first, otherwise the first frame
    /// of an animated gif preview, rendered once into the user cache with ffmpeg.
    pub fn thumbnail(&self) -> Option<PathBuf> {
        for name in ["preview.jpg", "preview.png"] {
            let candidate = self.dir.join(name);
            if candidate.is_file() {
                return Some(candidate);
            }
        }

        let preview = self.preview.clone().filter(|path| path.is_file())?;
        let is_gif = preview
            .extension()
            .and_then(|ext| ext.to_str())
            .map(|ext| ext.eq_ignore_ascii_case("gif"))
            .unwrap_or(false);
        if !is_gif {
            return Some(preview);
        }

        let thumbs = storm_plugin_api::cache_dir().join("storm-wallpaperengine/thumbs");
        let safe_id: String = self
            .id
            .chars()
            .map(|ch| if ch.is_ascii_alphanumeric() || ch == '-' || ch == '_' { ch } else { '_' })
            .collect();
        let cached = thumbs.join(format!("{safe_id}.jpg"));
        if cached.is_file() {
            return Some(cached);
        }
        if fs::create_dir_all(&thumbs).is_ok() {
            let rendered = std::process::Command::new("ffmpeg")
                .args(["-y", "-loglevel", "error", "-i"])
                .arg(&preview)
                .args(["-frames:v", "1", "-vf", "scale=480:-2"])
                .arg(&cached)
                .stdin(fs::File::open("/dev/null").map(std::process::Stdio::from).unwrap_or_else(|_| std::process::Stdio::null()))
                .status()
                .map(|status| status.success())
                .unwrap_or(false);
            if rendered && cached.is_file() {
                return Some(cached);
            }
        }
        Some(preview)
    }

    /// Playable natively (`caelestia wallpaper`) or through linux-wallpaperengine.
    pub fn playable(&self, lwe: bool) -> bool {
        match self.kind {
            Kind::Video => self.file.is_some(),
            Kind::Scene | Kind::Web => lwe,
            Kind::Other => false,
        }
    }
}

pub struct SourceInfo {
    pub label: String,
    pub path: String,
    pub count: usize,
}

pub struct Scan {
    pub projects: Vec<Project>,
    pub sources: Vec<SourceInfo>,
}

pub fn pictures_dir() -> PathBuf {
    std::env::var("XDG_PICTURES_DIR")
        .map(PathBuf::from)
        .unwrap_or_else(|_| storm_plugin_api::home_dir().join("Pictures"))
}

/// Directories that can contain `steamapps/`.
fn steam_roots() -> Vec<PathBuf> {
    let home = storm_plugin_api::home_dir();
    let candidates = [
        home.join(".local/share/Steam"),
        home.join(".steam/steam"),
        home.join(".steam/root"),
        home.join(".steam/debian-installation"),
        home.join(".var/app/com.valvesoftware.Steam/.local/share/Steam"),
        home.join("snap/steam/common/.local/share/Steam"),
    ];

    let mut roots = Vec::new();
    let mut seen = HashSet::new();

    fn add(roots: &mut Vec<PathBuf>, seen: &mut HashSet<PathBuf>, path: PathBuf) {
        if path.is_dir() {
            let key = fs::canonicalize(&path).unwrap_or_else(|_| path.clone());
            if seen.insert(key) {
                roots.push(path);
            }
        }
    }

    for root in candidates {
        add(&mut roots, &mut seen, root);
    }

    // Library folders from libraryfolders.vdf (includes secondary drives).
    let bases: Vec<PathBuf> = roots.clone();
    for base in bases {
        for vdf in [base.join("steamapps/libraryfolders.vdf"), base.join("config/libraryfolders.vdf")] {
            let Ok(text) = fs::read_to_string(&vdf) else { continue };
            for line in text.lines() {
                if let Some(value) = vdf_quoted(line, "path") {
                    add(&mut roots, &mut seen, PathBuf::from(value));
                }
            }
        }
    }

    roots
}

/// Reads `"key"  "value"` from one VDF line.
fn vdf_quoted(line: &str, key: &str) -> Option<String> {
    let trimmed = line.trim();
    let rest = trimmed.strip_prefix('"')?;
    let (found, tail) = rest.split_once('"')?;
    if found != key {
        return None;
    }
    let value = tail.trim_start().strip_prefix('"')?;
    let (value, _) = value.split_once('"')?;
    Some(value.replace("\\\\", "\\"))
}

fn is_video_path(path: &Path) -> bool {
    path.extension()
        .and_then(|e| e.to_str())
        .map(|e| VIDEO_EXTS.contains(&e.to_ascii_lowercase().as_str()))
        .unwrap_or(false)
}

fn find_video(dir: &Path) -> Option<PathBuf> {
    let mut found: Vec<PathBuf> = fs::read_dir(dir)
        .ok()?
        .filter_map(|entry| entry.ok().map(|e| e.path()))
        .filter(|path| path.is_file() && is_video_path(path))
        .collect();
    found.sort();
    found.into_iter().next()
}

fn load_project(dir: &Path, id: String) -> Option<Project> {
    let text = fs::read_to_string(dir.join("project.json")).ok()?;
    let json = Json::parse(&text)?;

    let title = json.str("title").map(str::trim).filter(|t| !t.is_empty()).unwrap_or(&id).to_string();
    let declared = json.str("type").map(|t| t.to_ascii_lowercase()).unwrap_or_default();
    let file_name = json.str("file").unwrap_or("");
    let declared_path = if file_name.is_empty() { None } else { Some(dir.join(file_name)) };

    let mut kind = match declared.as_str() {
        "video" => Kind::Video,
        "scene" => Kind::Scene,
        "web" => Kind::Web,
        "application" | "preset" => Kind::Other,
        _ => {
            let ext = declared_path
                .as_ref()
                .and_then(|p| p.extension())
                .and_then(|e| e.to_str())
                .map(|e| e.to_ascii_lowercase());
            match ext.as_deref() {
                Some("mp4" | "mkv" | "webm" | "mov" | "avi") => Kind::Video,
                Some("html" | "htm") => Kind::Web,
                _ if dir.join("scene.pkg").is_file() || dir.join("scene.json").is_file() => Kind::Scene,
                _ => Kind::Other,
            }
        }
    };

    let file = if kind == Kind::Video {
        let candidate = declared_path.filter(|p| p.is_file() && is_video_path(p));
        let resolved = candidate.or_else(|| find_video(dir));
        if resolved.is_none() {
            kind = Kind::Other;
        }
        resolved
    } else {
        declared_path.filter(|p| p.is_file())
    };

    let preview = json
        .str("preview")
        .map(|name| dir.join(name))
        .filter(|p| p.is_file())
        .or_else(|| {
            ["preview.jpg", "preview.png", "preview.gif"]
                .iter()
                .map(|name| dir.join(name))
                .find(|p| p.is_file())
        });

    Some(Project { id, title, kind, dir: dir.to_path_buf(), file, preview })
}

/// Walks `root` up to `depth` levels and collects every directory that has a `project.json`.
fn collect_projects(root: &Path, depth: usize, prefix: &str, out: &mut Vec<Project>, seen: &mut HashSet<PathBuf>) {
    if depth == 0 {
        return;
    }
    let Ok(entries) = fs::read_dir(root) else { return };
    let mut dirs: Vec<PathBuf> = entries
        .filter_map(|entry| entry.ok().map(|e| e.path()))
        .filter(|path| path.is_dir())
        .collect();
    dirs.sort();

    for dir in dirs {
        let canonical = fs::canonicalize(&dir).unwrap_or_else(|_| dir.clone());
        if !seen.insert(canonical) {
            continue;
        }
        let name = dir.file_name().and_then(|n| n.to_str()).unwrap_or("").to_string();
        if name.is_empty() || name.starts_with('.') || name == "target" {
            continue;
        }
        if dir.join("project.json").is_file() {
            let id = if prefix.is_empty() { name.clone() } else { format!("{prefix}-{name}") };
            if let Some(project) = load_project(&dir, id) {
                out.push(project);
            }
        } else {
            collect_projects(&dir, depth - 1, prefix, out, seen);
        }
    }
}

fn dedupe_id(project: &mut Project, used: &mut HashSet<String>) {
    if used.insert(project.id.clone()) {
        return;
    }
    let base = project.id.clone();
    let mut n = 2;
    loop {
        let candidate = format!("{base}-{n}");
        if used.insert(candidate.clone()) {
            project.id = candidate;
            return;
        }
        n += 1;
    }
}

pub fn scan(extra_dir: &str) -> Scan {
    let mut projects: Vec<Project> = Vec::new();
    let mut used_ids: HashSet<String> = HashSet::new();
    let mut seen_dirs: HashSet<PathBuf> = HashSet::new();
    let mut sources: Vec<SourceInfo> = Vec::new();

    for root in steam_roots() {
        let steamapps = root.join("steamapps");

        let workshop = steamapps.join("workshop/content/431960");
        if workshop.is_dir() {
            let before = projects.len();
            let Ok(entries) = fs::read_dir(&workshop) else { continue };
            let mut dirs: Vec<PathBuf> = entries
                .filter_map(|entry| entry.ok().map(|e| e.path()))
                .filter(|path| path.is_dir())
                .collect();
            dirs.sort();
            for dir in dirs {
                let id = dir.file_name().and_then(|n| n.to_str()).unwrap_or("").to_string();
                if id.is_empty() {
                    continue;
                }
                if let Some(project) = load_project(&dir, id) {
                    projects.push(project);
                }
            }
            for project in projects.iter_mut().skip(before) {
                dedupe_id(project, &mut used_ids);
            }
            sources.push(SourceInfo {
                label: "Steam Workshop".into(),
                path: workshop.display().to_string(),
                count: projects.len() - before,
            });
        }

        let projects_dir = steamapps.join("common/wallpaper_engine/projects");
        if projects_dir.is_dir() {
            let before = projects.len();
            collect_projects(&projects_dir, 3, "local", &mut projects, &mut seen_dirs);
            let local: Vec<&mut Project> = projects.iter_mut().skip(before).collect();
            for project in local {
                dedupe_id(project, &mut used_ids);
            }
            sources.push(SourceInfo {
                label: "Local projects".into(),
                path: projects_dir.display().to_string(),
                count: projects.len() - before,
            });
        }
    }

    let extra = extra_dir.trim();
    if !extra.is_empty() {
        let path = storm_plugin_api::expand_tilde(extra);
        if path.is_dir() {
            let before = projects.len();
            collect_projects(&path, 4, "extra", &mut projects, &mut seen_dirs);
            let added: Vec<&mut Project> = projects.iter_mut().skip(before).collect();
            for project in added {
                dedupe_id(project, &mut used_ids);
            }
            sources.push(SourceInfo {
                label: "Extra folder".into(),
                path: path.display().to_string(),
                count: projects.len() - before,
            });
        } else {
            sources.push(SourceInfo {
                label: "Extra folder (not found)".into(),
                path: path.display().to_string(),
                count: 0,
            });
        }
    }

    projects.sort_by(|a, b| {
        a.title
            .to_lowercase()
            .cmp(&b.title.to_lowercase())
            .then_with(|| a.id.cmp(&b.id))
    });

    Scan { projects, sources }
}

/// Directory of the `linux-wallpaperengine` executable, if installed.
pub fn find_lwe() -> Option<PathBuf> {
    if let Some(paths) = std::env::var_os("PATH") {
        for dir in std::env::split_paths(&paths) {
            let candidate = dir.join("linux-wallpaperengine");
            if candidate.is_file() {
                return Some(candidate);
            }
        }
    }
    for dir in ["/usr/bin", "/usr/local/bin", "/opt/linux-wallpaperengine"] {
        let candidate = Path::new(dir).join("linux-wallpaperengine");
        if candidate.is_file() {
            return Some(candidate);
        }
    }
    None
}
