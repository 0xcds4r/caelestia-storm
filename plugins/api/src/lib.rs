#![allow(dead_code)]

//! Small helper library for writing Caelestia Storm plugins in Rust.
//!
//! No dependencies: everything the shell expects (JSON on stdout, `key=value` state files) is built
//! here, so a plugin is usually just `match` on the command plus a few builders from this module.
//!
//! ```no_run
//! use storm_plugin_api as api;
//! use storm_plugin_api::{Action, Capability, Event, Fields, Plugin, State, Widget};
//!
//! fn main() {
//!     let plugin = Plugin::new("demo", "0.1.0")
//!         .description("Demo plugin")
//!         .capabilities([Capability::Widget, Capability::Window]);
//!
//!     match std::env::args().nth(1).as_deref() {
//!         Some("info") => println!("{}", plugin.info()),
//!         Some("widgets") => println!("{}", api::widgets(&[Widget::new("load").icon("speed").text("0.4")])),
//!         _ => {}
//!     }
//! }
//! ```

use std::collections::BTreeMap;
use std::path::PathBuf;

/// Version of this helper crate (the API itself, not the plugin using it).
pub const VERSION: &str = env!("CARGO_PKG_VERSION");

// --- JSON output ------------------------------------------------------------------------------

/// Escapes a string for embedding in JSON.
pub fn escape(value: &str) -> String {
    let mut out = String::with_capacity(value.len());
    for ch in value.chars() {
        match ch {
            '"' => out.push_str("\\\""),
            '\\' => out.push_str("\\\\"),
            '\n' => out.push_str("\\n"),
            '\r' => out.push_str("\\r"),
            '\t' => out.push_str("\\t"),
            c if (c as u32) < 0x20 => out.push_str(&format!("\\u{:04x}", c as u32)),
            c => out.push(c),
        }
    }
    out
}

/// A JSON string literal.
pub fn string(value: &str) -> String {
    format!("\"{}\"", escape(value))
}

/// A JSON number (integers are printed without a fractional part).
pub fn number(value: f64) -> String {
    if value.fract() == 0.0 {
        format!("{}", value as i64)
    } else {
        format!("{value}")
    }
}

/// Builds a JSON object, skipping empty strings and unset options.
#[derive(Default)]
pub struct Fields(Vec<String>);

impl Fields {
    pub fn new() -> Self {
        Self::default()
    }

    /// Adds a string field; empty values are omitted.
    pub fn text(mut self, key: &str, value: &str) -> Self {
        if !value.is_empty() {
            self.0.push(format!("{}: {}", string(key), string(value)));
        }
        self
    }

    /// Adds a string field; `None` is omitted.
    pub fn opt_text(self, key: &str, value: Option<&str>) -> Self {
        match value {
            Some(value) => self.text(key, value),
            None => self,
        }
    }

    /// Adds a number field.
    pub fn num(mut self, key: &str, value: f64) -> Self {
        self.0.push(format!("{}: {}", string(key), number(value)));
        self
    }

    /// Adds an optional number field.
    pub fn opt_num(self, key: &str, value: Option<f64>) -> Self {
        match value {
            Some(value) => self.num(key, value),
            None => self,
        }
    }

    /// Adds a boolean field.
    pub fn bool(mut self, key: &str, value: bool) -> Self {
        self.0.push(format!("{}: {}", string(key), value));
        self
    }

    /// Adds a pre-rendered JSON value.
    pub fn raw(mut self, key: &str, value: String) -> Self {
        self.0.push(format!("{}: {}", string(key), value));
        self
    }

    pub fn build(self) -> String {
        format!("{{ {} }}", self.0.join(", "))
    }
}

/// Renders a JSON array from pre-rendered values.
pub fn array(items: &[String]) -> String {
    format!("[{}]", items.join(", "))
}

// --- Manifest ---------------------------------------------------------------------------------

#[derive(Clone, Copy, PartialEq, Eq)]
pub enum Capability {
    Schemes,
    Actions,
    Widget,
    Window,
    Desktop,
    Effects,
    Binds,
}

impl Capability {
    pub fn as_str(self) -> &'static str {
        match self {
            Self::Schemes => "schemes",
            Self::Actions => "actions",
            Self::Widget => "widget",
            Self::Window => "window",
            Self::Desktop => "desktop",
            Self::Effects => "effects",
            Self::Binds => "binds",
        }
    }
}

/// `info` output.
pub struct Plugin {
    id: String,
    name: String,
    description: String,
    version: String,
    capabilities: Vec<Capability>,
}

impl Plugin {
    pub fn new(name: &str, version: &str) -> Self {
        Self {
            id: name.to_string(),
            name: name.to_string(),
            description: String::new(),
            version: version.to_string(),
            capabilities: Vec::new(),
        }
    }

    pub fn id(mut self, id: &str) -> Self {
        self.id = id.to_string();
        self
    }

    pub fn description(mut self, description: &str) -> Self {
        self.description = description.to_string();
        self
    }

    pub fn capabilities(mut self, capabilities: impl IntoIterator<Item = Capability>) -> Self {
        self.capabilities = capabilities.into_iter().collect();
        self
    }

    pub fn info(&self) -> String {
        let capabilities: Vec<String> = self.capabilities.iter().map(|c| string(c.as_str())).collect();
        Fields::new()
            .text("name", &self.name)
            .text("description", &self.description)
            .text("version", &self.version)
            .raw("capabilities", array(&capabilities))
            .build()
    }

    /// True if the plugin declared this capability.
    pub fn has(&self, capability: Capability) -> bool {
        self.capabilities.contains(&capability)
    }
}

// --- Schemes / actions ------------------------------------------------------------------------

pub struct Scheme<'a> {
    pub id: &'a str,
    pub name: &'a str,
    pub seed: &'a str,
    pub mode: Option<&'a str>,
    pub variant: Option<&'a str>,
}

impl<'a> Scheme<'a> {
    pub fn new(id: &'a str, name: &'a str, seed: &'a str) -> Self {
        Self {
            id,
            name,
            seed,
            mode: None,
            variant: None,
        }
    }

    pub fn mode(mut self, mode: &'a str) -> Self {
        self.mode = Some(mode);
        self
    }

    pub fn variant(mut self, variant: &'a str) -> Self {
        self.variant = Some(variant);
        self
    }

    pub fn json(&self) -> String {
        Fields::new()
            .text("id", self.id)
            .text("name", self.name)
            .text("seed", self.seed)
            .opt_text("mode", self.mode)
            .opt_text("variant", self.variant)
            .build()
    }
}

pub fn schemes(schemes: &[Scheme<'_>]) -> String {
    array(&schemes.iter().map(|scheme| scheme.json()).collect::<Vec<_>>())
}

pub struct Action<'a> {
    pub id: &'a str,
    pub name: &'a str,
}

impl<'a> Action<'a> {
    pub fn new(id: &'a str, name: &'a str) -> Self {
        Self { id, name }
    }

    pub fn json(&self) -> String {
        Fields::new().text("id", self.id).text("name", self.name).build()
    }
}

pub fn actions(actions: &[Action<'_>]) -> String {
    array(&actions.iter().map(|action| action.json()).collect::<Vec<_>>())
}

// --- Bar widgets ------------------------------------------------------------------------------

#[derive(Default)]
pub struct Widget<'a> {
    pub id: &'a str,
    pub icon: &'a str,
    pub text: &'a str,
    pub tooltip: &'a str,
}

impl<'a> Widget<'a> {
    pub fn new(id: &'a str) -> Self {
        Self {
            id,
            ..Self::default()
        }
    }

    pub fn icon(mut self, icon: &'a str) -> Self {
        self.icon = icon;
        self
    }

    pub fn text(mut self, text: &'a str) -> Self {
        self.text = text;
        self
    }

    pub fn tooltip(mut self, tooltip: &'a str) -> Self {
        self.tooltip = tooltip;
        self
    }

    pub fn json(&self) -> String {
        Fields::new()
            .text("id", self.id)
            .text("icon", self.icon)
            .text("text", self.text)
            .text("tooltip", self.tooltip)
            .build()
    }
}

pub fn widgets(widgets: &[Widget<'_>]) -> String {
    array(&widgets.iter().map(|widget| widget.json()).collect::<Vec<_>>())
}

// --- Desktop widgets --------------------------------------------------------------------------

pub struct Desktop<'a> {
    pub id: &'a str,
    pub anchor: &'a str,
    pub margin: Option<f64>,
    pub width: Option<f64>,
    pub height: Option<f64>,
    pub icon: &'a str,
    pub title: &'a str,
    pub text: &'a str,
    pub subtext: &'a str,
    pub url: &'a str,
}

impl<'a> Desktop<'a> {
    pub fn new(id: &'a str, title: &'a str, text: &'a str) -> Self {
        Self {
            id,
            anchor: "top-left",
            margin: None,
            width: None,
            height: None,
            icon: "",
            title,
            text,
            subtext: "",
            url: "",
        }
    }

    pub fn anchor(mut self, anchor: &'a str) -> Self {
        self.anchor = anchor;
        self
    }

    pub fn margin(mut self, margin: f64) -> Self {
        self.margin = Some(margin);
        self
    }

    pub fn width(mut self, width: f64) -> Self {
        self.width = Some(width);
        self
    }

    pub fn icon(mut self, icon: &'a str) -> Self {
        self.icon = icon;
        self
    }

    pub fn subtext(mut self, subtext: &'a str) -> Self {
        self.subtext = subtext;
        self
    }

    /// Turns the card into a render-only web view of `url`.
    pub fn url(mut self, url: &'a str) -> Self {
        self.url = url;
        self
    }

    pub fn height(mut self, height: f64) -> Self {
        self.height = Some(height);
        self
    }

    pub fn json(&self) -> String {
        Fields::new()
            .text("id", self.id)
            .text("anchor", self.anchor)
            .opt_num("margin", self.margin)
            .opt_num("width", self.width)
            .opt_num("height", self.height)
            .text("url", self.url)
            .text("icon", self.icon)
            .text("title", self.title)
            .text("text", self.text)
            .text("subtext", self.subtext)
            .build()
    }
}

pub fn desktop(widgets: &[Desktop<'_>]) -> String {
    Fields::new()
        .raw("widgets", array(&widgets.iter().map(|widget| widget.json()).collect::<Vec<_>>()))
        .build()
}

// --- Background effects -----------------------------------------------------------------------

/// One animated background effect, rendered by the shell behind every window.
///
/// The shell understands `snow`; unknown types are ignored, so a plugin can ship a newer effect
/// and still work on an older shell.
pub struct Effect<'a> {
    pub kind: &'a str,
    params: Vec<(String, String)>,
    uniforms: Vec<(String, String)>,
}

impl<'a> Effect<'a> {
    pub fn new(kind: &'a str) -> Self {
        Self { kind, params: Vec::new(), uniforms: Vec::new() }
    }

    /// A fragment shader shipped by the plugin. `fragment` is relative to the plugin executable and
    /// has to be baked for Qt's RHI (`qsb --qt6 -o effect.frag.qsb effect.frag`).
    ///
    /// The shell always binds `time` (seconds) and `resolution` (pixels); everything else is up to
    /// the plugin and goes through `uniform*`.
    pub fn shader(id: &'a str, fragment: &'a str) -> Self {
        Self::new("shader").text("id", id).text("fragment", fragment)
    }

    /// Render scale of the effect surface: 1 = native, 0.5 = a quarter of the pixels scaled up
    /// (much cheaper, slightly softer).
    pub fn render_scale(mut self, value: f64) -> Self {
        self.params.push(("renderScale".to_string(), number(value)));
        self
    }

    /// Multiplier for the `time` uniform (1 = real seconds).
    pub fn time_scale(mut self, value: f64) -> Self {
        self.params.push(("timeScale".to_string(), number(value)));
        self
    }

    /// Numeric uniform (`float` in the shader).
    pub fn uniform(mut self, key: &str, value: f64) -> Self {
        self.uniforms.push((key.to_string(), number(value)));
        self
    }

    /// `vec2`/`vec3`/`vec4` uniform; 2–4 values.
    pub fn uniform_vec(mut self, key: &str, values: &[f64]) -> Self {
        let items: Vec<String> = values.iter().map(|value| number(*value)).collect();
        self.uniforms.push((key.to_string(), array(&items)));
        self
    }

    /// Colour uniform (`vec4` in the shader), given as `#rrggbb` or `#aarrggbb`.
    pub fn uniform_colour(mut self, key: &str, value: &str) -> Self {
        self.uniforms.push((key.to_string(), string(value)));
        self
    }

    /// Boolean uniform (arrives as `true`/`false`).
    pub fn uniform_bool(mut self, key: &str, value: bool) -> Self {
        self.uniforms.push((key.to_string(), value.to_string()));
        self
    }

    /// Image input for the fragment shader (a `sampler2D` uniform named `key`). The path is
    /// relative to the plugin executable; the shell loads it into a `ShaderEffectSource`.
    pub fn texture(mut self, key: &str, path: &str) -> Self {
        let existing = self
            .params
            .iter_mut()
            .find(|(name, _)| name == "textures");

        match existing {
            Some((_, value)) => {
                let inner = value.trim_start_matches('{').trim_end_matches('}').trim();
                let entry = format!("{}: {}", string(key), string(path));
                *value = if inner.is_empty() {
                    format!("{{ {entry} }}")
                } else {
                    format!("{{ {inner}, {entry} }}")
                };
            }
            None => self.params.push((
                "textures".to_string(),
                format!("{{ {}: {} }}", string(key), string(path)),
            )),
        }

        self
    }

    /// Numeric parameter (e.g. `density`, `wind`, `speed`).
    pub fn num(mut self, key: &str, value: f64) -> Self {
        self.params.push((key.to_string(), number(value)));
        self
    }

    /// Boolean parameter, sent as `true`/`false`.
    pub fn bool(mut self, key: &str, value: bool) -> Self {
        self.params.push((key.to_string(), value.to_string()));
        self
    }

    /// String parameter (colours, presets, ...).
    pub fn text(mut self, key: &str, value: &str) -> Self {
        self.params.push((key.to_string(), string(value)));
        self
    }

    pub fn json(&self) -> String {
        let mut fields = Fields::new().text("type", self.kind);

        for (key, value) in &self.params {
            fields = fields.raw(key, value.clone());
        }

        if !self.uniforms.is_empty() {
            let items: Vec<String> = self
                .uniforms
                .iter()
                .map(|(key, value)| format!("{}: {}", string(key), value))
                .collect();
            fields = fields.raw("uniforms", format!("{{ {} }}", items.join(", ")));
        }

        fields.build()
    }
}

/// `effects` output: `{"effects": [{"type": "snow", ...}]}`.
pub fn effects(effects: &[Effect<'_>]) -> String {
    Fields::new()
        .raw("effects", array(&effects.iter().map(|effect| effect.json()).collect::<Vec<_>>()))
        .build()
}

// --- Keyboard shortcuts -----------------------------------------------------------------------

/// A global shortcut the shell registers for the plugin (Hyprland bind, called as
/// `run bind <id>` when pressed).
pub struct Bind<'a> {
    pub id: &'a str,
    pub key: &'a str,
    pub description: &'a str,
}

impl<'a> Bind<'a> {
    pub fn new(id: &'a str, key: &'a str) -> Self {
        Self { id, key, description: "" }
    }

    pub fn description(mut self, description: &'a str) -> Self {
        self.description = description;
        self
    }

    pub fn json(&self) -> String {
        Fields::new()
            .text("id", self.id)
            .text("key", self.key)
            .text("description", self.description)
            .build()
    }
}

/// `binds` output: `[{"id": "toggle", "key": "CTRL + SUPER + SHIFT + S", "description": "..."}]`.
pub fn binds(binds: &[Bind<'_>]) -> String {
    array(&binds.iter().map(|bind| bind.json()).collect::<Vec<_>>())
}

// --- Windows ----------------------------------------------------------------------------------

pub struct Choice<'a> {
    pub value: &'a str,
    pub text: &'a str,
}

pub fn choice<'a>(value: &'a str, text: &'a str) -> Choice<'a> {
    Choice { value, text }
}

/// Shorthand for `Row::Slider` (the shell picks the number of decimals from the range).
pub fn slider<'a>(
    id: &'a str,
    label: &'a str,
    min: f64,
    max: f64,
    value: f64,
    decimals: Option<u8>,
) -> Row<'a> {
    Row::Slider { id, label, min: Some(min), max: Some(max), value, decimals }
}

/// One tile of a `Row::Gallery` wallpaper picker: thumbnail + title, clicking applies `value`.
pub struct Thumb<'a> {
    pub value: &'a str,
    pub text: &'a str,
    pub image: &'a str,
    pub badge: &'a str,
}

/// A gallery tile without a badge.
pub fn thumb<'a>(value: &'a str, text: &'a str, image: &'a str) -> Thumb<'a> {
    Thumb { value, text, image, badge: "" }
}

/// A gallery tile with a small corner badge (e.g. "video", "scene").
pub fn thumb_badge<'a>(value: &'a str, text: &'a str, image: &'a str, badge: &'a str) -> Thumb<'a> {
    Thumb { value, text, image, badge }
}

/// One control row in a plugin window.
pub enum Row<'a> {
    Section(&'a str),
    Text(&'a str),
    Info {
        label: &'a str,
        subtext: &'a str,
        value: &'a str,
    },
    Toggle {
        id: &'a str,
        label: &'a str,
        subtext: &'a str,
        value: bool,
    },
    Button {
        id: &'a str,
        label: &'a str,
        subtext: &'a str,
        icon: &'a str,
    },
    TextField {
        id: &'a str,
        label: &'a str,
        value: &'a str,
        placeholder: &'a str,
    },
    Slider {
        id: &'a str,
        label: &'a str,
        min: Option<f64>,
        max: Option<f64>,
        value: f64,
        /// Digits after the decimal point; the shell guesses from the range when `None`.
        decimals: Option<u8>,
    },
    Choice {
        id: &'a str,
        label: &'a str,
        value: &'a str,
        options: &'a [Choice<'a>],
    },
    /// A two-column grid of clickable thumbnail cards; clicking sends `event <id> <value>`.
    Gallery {
        id: &'a str,
        label: &'a str,
        value: &'a str,
        options: &'a [Thumb<'a>],
    },
    Webview {
        url: &'a str,
        height: Option<f64>,
    },
}

impl<'a> Row<'a> {
    /// A section header row.
    pub fn section(text: &'a str) -> Self {
        Row::Section(text)
    }

    /// A free-form paragraph.
    pub fn text(text: &'a str) -> Self {
        Row::Text(text)
    }

    /// A read-only `label: value` row.
    pub fn info(label: &'a str, value: &'a str) -> Self {
        Row::Info { label, subtext: "", value }
    }

    /// A read-only `label: value` row with a subtext under the label.
    pub fn info_with(label: &'a str, subtext: &'a str, value: &'a str) -> Self {
        Row::Info { label, subtext, value }
    }

    /// A button row with an icon and no subtext.
    pub fn button(id: &'a str, label: &'a str, icon: &'a str) -> Self {
        Row::Button { id, label, subtext: "", icon }
    }

    /// A toggle row with no subtext.
    pub fn toggle(id: &'a str, label: &'a str, value: bool) -> Self {
        Row::Toggle { id, label, subtext: "", value }
    }

    /// A text field row with a placeholder.
    pub fn textfield(id: &'a str, label: &'a str, value: &'a str, placeholder: &'a str) -> Self {
        Row::TextField { id, label, value, placeholder }
    }

    pub fn json(&self) -> String {
        match self {
            Row::Section(text) => Fields::new().text("type", "section").text("text", text).build(),
            Row::Text(text) => Fields::new().text("type", "text").text("text", text).build(),
            Row::Info { label, subtext, value } => Fields::new()
                .text("type", "info")
                .text("label", label)
                .text("subtext", subtext)
                .text("value", value)
                .build(),
            Row::Toggle { id, label, subtext, value } => Fields::new()
                .text("type", "toggle")
                .text("id", id)
                .text("label", label)
                .text("subtext", subtext)
                .bool("value", *value)
                .build(),
            Row::Button { id, label, subtext, icon } => Fields::new()
                .text("type", "button")
                .text("id", id)
                .text("label", label)
                .text("subtext", subtext)
                .text("icon", icon)
                .build(),
            Row::TextField { id, label, value, placeholder } => Fields::new()
                .text("type", "textfield")
                .text("id", id)
                .text("label", label)
                .text("value", value)
                .text("placeholder", placeholder)
                .build(),
            Row::Slider { id, label, min, max, value, decimals } => Fields::new()
                .text("type", "slider")
                .text("id", id)
                .text("label", label)
                .opt_num("min", *min)
                .opt_num("max", *max)
                .num("value", *value)
                .opt_num("decimals", decimals.map(f64::from))
                .build(),
            Row::Webview { url, height } => Fields::new()
                .text("type", "webview")
                .text("url", url)
                .opt_num("height", *height)
                .build(),
            Row::Choice { id, label, value, options } => Fields::new()
                .text("type", "choice")
                .text("id", id)
                .text("label", label)
                .text("value", value)
                .raw(
                    "options",
                    array(
                        &options
                            .iter()
                            .map(|option| Fields::new().text("value", option.value).text("text", option.text).build())
                            .collect::<Vec<_>>(),
                    ),
                )
                .build(),
            Row::Gallery { id, label, value, options } => Fields::new()
                .text("type", "gallery")
                .text("id", id)
                .text("label", label)
                .text("value", value)
                .raw(
                    "options",
                    array(
                        &options
                            .iter()
                            .map(|option| {
                                Fields::new()
                                    .text("value", option.value)
                                    .text("text", option.text)
                                    .text("image", option.image)
                                    .text("badge", option.badge)
                                    .build()
                            })
                            .collect::<Vec<_>>(),
                    ),
                )
                .build(),
        }
    }
}

pub struct Page<'a> {
    pub id: &'a str,
    pub label: &'a str,
    pub rows: Vec<Row<'a>>,
}

impl<'a> Page<'a> {
    pub fn new(id: &'a str, label: &'a str) -> Self {
        Self {
            id,
            label,
            rows: Vec::new(),
        }
    }

    pub fn rows(mut self, rows: Vec<Row<'a>>) -> Self {
        self.rows = rows;
        self
    }

    pub fn json(&self) -> String {
        Fields::new()
            .text("id", self.id)
            .text("label", self.label)
            .raw("sections", array(&self.rows.iter().map(|row| row.json()).collect::<Vec<_>>()))
            .build()
    }
}

pub struct Window<'a> {
    pub title: &'a str,
    pub icon: &'a str,
    pub width: Option<f64>,
    pub height: Option<f64>,
    pub pages: Vec<Page<'a>>,
}

impl<'a> Window<'a> {
    pub fn new(title: &'a str) -> Self {
        Self {
            title,
            icon: "",
            width: None,
            height: None,
            pages: Vec::new(),
        }
    }

    pub fn icon(mut self, icon: &'a str) -> Self {
        self.icon = icon;
        self
    }

    pub fn size(mut self, width: f64, height: f64) -> Self {
        self.width = Some(width);
        self.height = Some(height);
        self
    }

    pub fn pages(mut self, pages: Vec<Page<'a>>) -> Self {
        self.pages = pages;
        self
    }

    pub fn json(&self) -> String {
        Fields::new()
            .text("title", self.title)
            .text("icon", self.icon)
            .opt_num("width", self.width)
            .opt_num("height", self.height)
            .raw("pages", array(&self.pages.iter().map(|page| page.json()).collect::<Vec<_>>()))
            .build()
    }
}

// --- JSON input -------------------------------------------------------------------------------

/// A parsed JSON value. The shell speaks JSON to plugins (`event <id> <json>`) and plugin data
/// files (Wallpaper Engine's `project.json`, package manifests, ...) are JSON too, so the crate
/// ships a dependency-free reader next to the output builders.
///
/// ```no_run
/// # let text = r#"{"title": "Aurora", "type": "scene", "tags": ["4K"]}"#;
/// let json = storm_plugin_api::Json::parse(text).unwrap();
/// assert_eq!(json.str("title"), Some("Aurora"));
/// assert_eq!(json.strings("tags"), vec!["4K".to_string()]);
/// ```
#[derive(Debug, Clone, PartialEq)]
pub enum Json {
    Null,
    Bool(bool),
    Num(f64),
    Str(String),
    Arr(Vec<Json>),
    Obj(BTreeMap<String, Json>),
}

impl Json {
    /// Parses a complete JSON document; returns `None` for trailing garbage or malformed input.
    pub fn parse(text: &str) -> Option<Json> {
        let mut parser = JsonParser { bytes: text.as_bytes(), at: 0 };
        parser.skip_ws();
        let value = parser.value()?;
        parser.skip_ws();
        (parser.at == parser.bytes.len()).then_some(value)
    }

    /// Field lookup on an object.
    pub fn get(&self, key: &str) -> Option<&Json> {
        match self {
            Json::Obj(map) => map.get(key),
            _ => None,
        }
    }

    /// Index lookup on an array.
    pub fn index(&self, index: usize) -> Option<&Json> {
        match self {
            Json::Arr(items) => items.get(index),
            _ => None,
        }
    }

    pub fn is_null(&self) -> bool {
        matches!(self, Json::Null)
    }

    pub fn as_str(&self) -> Option<&str> {
        match self {
            Json::Str(value) => Some(value),
            _ => None,
        }
    }

    pub fn as_bool(&self) -> Option<bool> {
        match self {
            Json::Bool(value) => Some(*value),
            _ => None,
        }
    }

    pub fn as_f64(&self) -> Option<f64> {
        match self {
            Json::Num(value) => Some(*value),
            _ => None,
        }
    }

    pub fn as_array(&self) -> Option<&[Json]> {
        match self {
            Json::Arr(items) => Some(items),
            _ => None,
        }
    }

    /// Object field as a string (`None` when absent or not a string).
    pub fn str(&self, key: &str) -> Option<&str> {
        self.get(key)?.as_str()
    }

    /// Object field as a boolean.
    pub fn bool(&self, key: &str) -> Option<bool> {
        self.get(key)?.as_bool()
    }

    /// Object field as a number.
    pub fn f64(&self, key: &str) -> Option<f64> {
        self.get(key)?.as_f64()
    }

    /// Object field as an array of strings; non-string entries are skipped.
    pub fn strings(&self, key: &str) -> Vec<String> {
        self.get(key)
            .and_then(Json::as_array)
            .map(|items| items.iter().filter_map(|item| item.as_str().map(str::to_string)).collect())
            .unwrap_or_default()
    }

    /// Serializes the value back to JSON.
    pub fn to_json(&self) -> String {
        match self {
            Json::Null => "null".into(),
            Json::Bool(value) => value.to_string(),
            Json::Num(value) => number(*value),
            Json::Str(value) => string(value),
            Json::Arr(items) => array(&items.iter().map(Json::to_json).collect::<Vec<_>>()),
            Json::Obj(map) => {
                let fields: Vec<String> = map
                    .iter()
                    .map(|(key, value)| format!("{}: {}", string(key), value.to_json()))
                    .collect();
                format!("{{ {} }}", fields.join(", "))
            }
        }
    }
}

struct JsonParser<'a> {
    bytes: &'a [u8],
    at: usize,
}

impl JsonParser<'_> {
    fn skip_ws(&mut self) {
        while self.at < self.bytes.len() && matches!(self.bytes[self.at], b' ' | b'\n' | b'\r' | b'\t') {
            self.at += 1;
        }
    }

    fn value(&mut self) -> Option<Json> {
        self.skip_ws();
        match *self.bytes.get(self.at)? {
            b'{' => self.object(),
            b'[' => self.array(),
            b'"' => self.string().map(Json::Str),
            b't' => {
                self.literal("true")?;
                Some(Json::Bool(true))
            }
            b'f' => {
                self.literal("false")?;
                Some(Json::Bool(false))
            }
            b'n' => {
                self.literal("null")?;
                Some(Json::Null)
            }
            _ => self.number(),
        }
    }

    fn literal(&mut self, word: &str) -> Option<()> {
        if self.bytes[self.at..].starts_with(word.as_bytes()) {
            self.at += word.len();
            Some(())
        } else {
            None
        }
    }

    fn number(&mut self) -> Option<Json> {
        let start = self.at;
        while self.at < self.bytes.len()
            && matches!(self.bytes[self.at], b'-' | b'+' | b'.' | b'e' | b'E' | b'0'..=b'9')
        {
            self.at += 1;
        }
        if self.at == start {
            return None;
        }
        std::str::from_utf8(&self.bytes[start..self.at]).ok()?.parse::<f64>().ok().map(Json::Num)
    }

    fn object(&mut self) -> Option<Json> {
        self.at += 1; // {
        let mut map = BTreeMap::new();
        self.skip_ws();
        if self.bytes.get(self.at) == Some(&b'}') {
            self.at += 1;
            return Some(Json::Obj(map));
        }
        loop {
            self.skip_ws();
            let key = self.string()?;
            self.skip_ws();
            if self.bytes.get(self.at) != Some(&b':') {
                return None;
            }
            self.at += 1;
            let value = self.value()?;
            map.insert(key, value);
            self.skip_ws();
            match self.bytes.get(self.at) {
                Some(b',') => self.at += 1,
                Some(b'}') => {
                    self.at += 1;
                    return Some(Json::Obj(map));
                }
                _ => return None,
            }
        }
    }

    fn array(&mut self) -> Option<Json> {
        self.at += 1; // [
        let mut items = Vec::new();
        self.skip_ws();
        if self.bytes.get(self.at) == Some(&b']') {
            self.at += 1;
            return Some(Json::Arr(items));
        }
        loop {
            items.push(self.value()?);
            self.skip_ws();
            match self.bytes.get(self.at) {
                Some(b',') => self.at += 1,
                Some(b']') => {
                    self.at += 1;
                    return Some(Json::Arr(items));
                }
                _ => return None,
            }
        }
    }

    fn string(&mut self) -> Option<String> {
        if self.bytes.get(self.at) != Some(&b'"') {
            return None;
        }
        self.at += 1;
        let mut out = String::new();
        loop {
            let byte = *self.bytes.get(self.at)?;
            match byte {
                b'"' => {
                    self.at += 1;
                    return Some(out);
                }
                b'\\' => {
                    self.at += 1;
                    let escape = *self.bytes.get(self.at)?;
                    self.at += 1;
                    match escape {
                        b'"' => out.push('"'),
                        b'\\' => out.push('\\'),
                        b'/' => out.push('/'),
                        b'b' => out.push('\u{8}'),
                        b'f' => out.push('\u{c}'),
                        b'n' => out.push('\n'),
                        b'r' => out.push('\r'),
                        b't' => out.push('\t'),
                        b'u' => {
                            let mut code = self.hex4()?;
                            self.at += 4;
                            if (0xd800..0xdc00).contains(&code)
                                && self.bytes.get(self.at) == Some(&b'\\')
                                && self.bytes.get(self.at + 1) == Some(&b'u')
                            {
                                self.at += 2;
                                let low = self.hex4()?;
                                self.at += 4;
                                code = 0x10000 + ((code - 0xd800) << 10) + (low - 0xdc00);
                            }
                            out.push(char::from_u32(code).unwrap_or('\u{fffd}'));
                        }
                        _ => return None,
                    }
                }
                b if b < 0x20 => return None,
                _ => {
                    let rest = std::str::from_utf8(&self.bytes[self.at..]).ok()?;
                    let ch = rest.chars().next()?;
                    out.push(ch);
                    self.at += ch.len_utf8();
                }
            }
        }
    }

    fn hex4(&self) -> Option<u32> {
        let slice = self.bytes.get(self.at..self.at + 4)?;
        u32::from_str_radix(std::str::from_utf8(slice).ok()?, 16).ok()
    }
}

// --- Events -----------------------------------------------------------------------------------

/// A control value sent by the shell as `plugin event <id> <json>`.
pub enum EventValue {
    Bool(bool),
    Number(f64),
    Text(String),
}

impl EventValue {
    pub fn as_bool(&self) -> bool {
        match self {
            Self::Bool(value) => *value,
            Self::Number(value) => *value != 0.0,
            Self::Text(value) => value == "true",
        }
    }

    pub fn as_f64(&self) -> f64 {
        match self {
            Self::Bool(value) => i32::from(*value) as f64,
            Self::Number(value) => *value,
            Self::Text(value) => value.parse().unwrap_or(0.0),
        }
    }

    pub fn as_text(&self) -> String {
        match self {
            Self::Bool(value) => value.to_string(),
            Self::Number(value) => number(*value),
            Self::Text(value) => value.clone(),
        }
    }
}

pub struct Event {
    pub control: String,
    pub value: EventValue,
}

impl Event {
    /// Parses `[control, json-value]` (the arguments after `event`). A missing value means `true`,
    /// so buttons can be handled like `event reset`.
    pub fn parse(args: &[String]) -> Option<Self> {
        let control = args.first()?.clone();
        let raw = args.get(1).map(|value| value.trim()).unwrap_or("true");

        // The shell sends JSON, so decode strings properly (escaped quotes, \uXXXX, newlines).
        let value = match Json::parse(raw) {
            Some(Json::Bool(value)) => EventValue::Bool(value),
            Some(Json::Num(value)) => EventValue::Number(value),
            Some(Json::Str(value)) => EventValue::Text(value),
            Some(Json::Null) => EventValue::Text(String::new()),
            Some(other) => EventValue::Text(other.to_json()),
            None => {
                let trimmed = raw.trim_matches('"');
                if trimmed == "true" || trimmed == "false" {
                    EventValue::Bool(trimmed == "true")
                } else if let Ok(number) = trimmed.parse::<f64>() {
                    EventValue::Number(number)
                } else {
                    EventValue::Text(trimmed.to_string())
                }
            }
        };

        Some(Self { control, value })
    }
}

// --- Paths ------------------------------------------------------------------------------------

pub fn home_dir() -> PathBuf {
    PathBuf::from(std::env::var("HOME").unwrap_or_else(|_| ".".into()))
}

/// `$VAR` when set and non-empty, otherwise `$HOME/<fallback>`.
pub fn env_dir(var: &str, fallback: &str) -> PathBuf {
    match std::env::var_os(var) {
        Some(value) if !value.is_empty() => PathBuf::from(value),
        _ => home_dir().join(fallback),
    }
}

pub fn config_dir() -> PathBuf {
    env_dir("XDG_CONFIG_HOME", ".config")
}

pub fn data_dir() -> PathBuf {
    env_dir("XDG_DATA_HOME", ".local/share")
}

pub fn cache_dir() -> PathBuf {
    env_dir("XDG_CACHE_HOME", ".cache")
}

pub fn state_dir() -> PathBuf {
    env_dir("XDG_STATE_HOME", ".local/state")
}

/// `$XDG_RUNTIME_DIR`, falling back to the system temp directory.
pub fn runtime_dir() -> PathBuf {
    match std::env::var_os("XDG_RUNTIME_DIR") {
        Some(value) if !value.is_empty() => PathBuf::from(value),
        _ => std::env::temp_dir(),
    }
}

/// Expands a leading `~` or `$HOME` in a user-supplied path.
pub fn expand_tilde(path: &str) -> PathBuf {
    let home = home_dir();
    if path == "~" {
        return home;
    }
    if let Some(rest) = path.strip_prefix("~/") {
        return home.join(rest);
    }
    for prefix in ["$HOME/", "${HOME}/"] {
        if let Some(rest) = path.strip_prefix(prefix) {
            return home.join(rest);
        }
    }
    PathBuf::from(path)
}

/// A tiny `key=value` store, one file per plugin.
pub struct State {
    path: PathBuf,
    values: BTreeMap<String, String>,
}

impl State {
    pub fn load(plugin_id: &str) -> Self {
        let path = state_dir().join(format!("{plugin_id}.conf"));
        let mut values = BTreeMap::new();

        if let Ok(text) = std::fs::read_to_string(&path) {
            for line in text.lines() {
                if let Some((key, value)) = line.split_once('=') {
                    values.insert(key.trim().to_string(), value.trim().to_string());
                }
            }
        }

        Self { path, values }
    }

    pub fn text(&self, key: &str, default: &str) -> String {
        self.values.get(key).cloned().unwrap_or_else(|| default.to_string())
    }

    pub fn bool(&self, key: &str, default: bool) -> bool {
        self.values.get(key).map(|value| value == "true").unwrap_or(default)
    }

    pub fn number(&self, key: &str, default: f64) -> f64 {
        self.values
            .get(key)
            .and_then(|value| value.parse().ok())
            .unwrap_or(default)
    }

    pub fn set(&mut self, key: &str, value: impl ToString) {
        self.values.insert(key.to_string(), value.to_string());
    }

    pub fn contains(&self, key: &str) -> bool {
        self.values.contains_key(key)
    }

    /// Every stored key, in sorted order.
    pub fn keys(&self) -> impl Iterator<Item = &str> {
        self.values.keys().map(String::as_str)
    }

    /// Every stored `key, value` pair, in sorted order.
    pub fn entries(&self) -> impl Iterator<Item = (&str, &str)> {
        self.values.iter().map(|(key, value)| (key.as_str(), value.as_str()))
    }

    /// Removes a key and returns its previous value.
    pub fn remove(&mut self, key: &str) -> Option<String> {
        self.values.remove(key)
    }

    /// Removes every key starting with `prefix`; returns how many were removed.
    pub fn remove_prefix(&mut self, prefix: &str) -> usize {
        let before = self.values.len();
        self.values.retain(|key, _| !key.starts_with(prefix));
        before - self.values.len()
    }

    /// Keeps only the entries for which `keep(key, value)` is true.
    pub fn retain<F: FnMut(&str, &str) -> bool>(&mut self, mut keep: F) {
        self.values.retain(|key, value| keep(key, value));
    }

    pub fn clear(&mut self) {
        self.values.clear();
    }

    /// Path of the backing `key=value` file.
    pub fn path(&self) -> &std::path::Path {
        &self.path
    }

    pub fn save(&self) -> std::io::Result<()> {
        if let Some(parent) = self.path.parent() {
            std::fs::create_dir_all(parent)?;
        }

        let body: String = self
            .values
            .iter()
            .map(|(key, value)| format!("{key}={value}\n"))
            .collect();

        std::fs::write(&self.path, body)
    }
}
