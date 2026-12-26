//! StormTree — a glowing Christmas tree on the desktop.
//!
//! Three trees, all drawn by fragment shaders on the background (or overlay) layer:
//!   code     — the JavaScript code tree (lisa_aiish)
//!   systemd  — the sysadmin tree of `systemctl stop ...` calls (sysxplore)
//!   linux    — the tree of Linux commands (sysxplore)

use storm_plugin_api as api;

use api::{Action, Bind, Capability, Effect, Event, EventValue, Page, Plugin, Row, State, choice};
use std::env;
use std::process::ExitCode;

const ID: &str = "storm-tree";
const VERSION: &str = env!("CARGO_PKG_VERSION");

const MODES: [(&str, &str, &str); 3] = [
    ("code", "Code tree", "shaders/code.frag.qsb"),
    ("systemd", "Sysadmin tree", "shaders/sysadmin.frag.qsb"),
    ("linux", "Linux tree", "shaders/linux.frag.qsb"),
];

fn plugin() -> Plugin {
    Plugin::new("StormTree", VERSION)
        .id(ID)
        .description("A glowing Christmas tree on the desktop: code, sysadmin or Linux edition")
        .capabilities([
            Capability::Effects,
            Capability::Window,
            Capability::Actions,
            Capability::Binds,
        ])
}

fn mode_shader(id: &str) -> &'static str {
    MODES.iter().find(|m| m.0 == id).map(|m| m.2).unwrap_or(MODES[0].2)
}

struct Settings {
    enabled: bool,
    overlay: bool,
    mode: String,
    scale: f64,
    glow: f64,
    speed: f64,
    panel: f64,
}

impl Settings {
    fn load() -> Self {
        let state = State::load(ID);
        let mode = state.text("mode", "code");
        let mode = if MODES.iter().any(|m| m.0 == mode.as_str()) { mode } else { "code".to_string() };

        Self {
            enabled: state.bool("enabled", true),
            overlay: state.bool("overlay", false),
            mode,
            scale: state.number("scale", 1.0),
            glow: state.number("glow", 0.65),
            speed: state.number("speed", 1.0),
            panel: state.number("panel", 1.0),
        }
    }

    fn save(&self) {
        let mut state = State::load(ID);
        state.set("enabled", self.enabled);
        state.set("overlay", self.overlay);
        state.set("mode", &self.mode);
        state.set("scale", self.scale);
        state.set("glow", self.glow);
        state.set("speed", self.speed);
        state.set("panel", self.panel);
        let _ = state.save();
    }

    fn reset(&mut self) {
        self.enabled = true;
        self.overlay = false;
        self.mode = "code".to_string();
        self.scale = 1.0;
        self.glow = 0.65;
        self.speed = 1.0;
        self.panel = 1.0;
    }
}

fn effects() -> String {
    let settings = Settings::load();

    if !settings.enabled {
        return api::effects(&[]);
    }

    let mut effect = Effect::shader("tree", mode_shader(&settings.mode))
        .text("layer", if settings.overlay { "overlay" } else { "background" })
        .time_scale(settings.speed)
        .render_scale(1.0)
        .uniform("zoom", settings.scale)
        .uniform("glow", settings.glow)
        .uniform("panel", settings.panel);

    if settings.mode != "code" {
        effect = effect
            .texture("tx", &format!("shaders/{}.png", settings.mode))
            .texture("pg", "shaders/peng.png");
    }

    api::effects(&[effect])
}

fn mode_choices() -> Vec<api::Choice<'static>> {
    MODES.iter().map(|m| choice(m.0, m.1)).collect()
}

fn window() -> String {
    let settings = Settings::load();

    api::Window::new("StormTree")
        .icon("park")
        .size(520.0, 600.0)
        .pages(vec![Page::new("tree", "Christmas tree").rows(vec![
            Row::Section("Christmas tree"),
            Row::Toggle {
                id: "enabled",
                label: "Tree on the desktop",
                subtext: "Drawn on the wallpaper, behind the windows",
                value: settings.enabled,
            },
            Row::Toggle {
                id: "overlay",
                label: "Above the windows",
                subtext: "Draws over everything, including fullscreen",
                value: settings.overlay,
            },
            Row::Choice {
                id: "mode",
                label: "Tree",
                value: &settings.mode,
                options: &mode_choices(),
            },
            api::slider("scale", "Size", 0.6, 1.4, settings.scale, Some(2)),
            api::slider("glow", "Glow", 0.0, 1.0, settings.glow, Some(2)),
            api::slider("speed", "Animation speed", 0.3, 2.5, settings.speed, Some(1)),
            api::slider("panel", "Backdrop", 0.0, 1.0, settings.panel, Some(2)),
            Row::Section("About"),
            Row::Text("Code tree after lisa_aiish, sysadmin and Linux trees after sysxplore."),
        ])])
        .json()
}

fn run(action: &str, target: Option<&str>) -> i32 {
    let mut settings = Settings::load();

    match action {
        "toggle" => {
            settings.enabled = !settings.enabled;
            settings.save();
            println!("Tree {}", if settings.enabled { "on" } else { "off" });
        }
        "bind" => match target {
            Some("toggle") | None => {
                settings.enabled = !settings.enabled;
                settings.save();
                println!("Tree {}", if settings.enabled { "on" } else { "off" });
            }
            Some(other) => {
                eprintln!("unknown bind: {other}");
                return 1;
            }
        },
        "status" => println!(
            "Tree {} · {} · {} · size {:.2} · glow {:.2}",
            if settings.enabled { "on" } else { "off" },
            if settings.overlay { "overlay" } else { "background" },
            settings.mode,
            settings.scale,
            settings.glow
        ),
        "reset" => {
            settings.reset();
            settings.save();
            println!("Tree reset");
        }
        _ => {
            eprintln!("unknown action: {action}");
            return 1;
        }
    }

    0
}

fn apply_event(control: &str, value: &EventValue) -> bool {
    let mut settings = Settings::load();

    match control {
        "enabled" => settings.enabled = value.as_bool(),
        "overlay" => settings.overlay = value.as_bool(),
        "mode" => {
            let text = value.as_text();
            if MODES.iter().any(|m| m.0 == text.as_str()) {
                settings.mode = text;
            }
        }
        "scale" => settings.scale = value.as_f64().clamp(0.6, 1.4),
        "glow" => settings.glow = value.as_f64().clamp(0.0, 1.0),
        "speed" => settings.speed = value.as_f64().clamp(0.3, 2.5),
        "panel" => settings.panel = value.as_f64().clamp(0.0, 1.0),
        "reset" => {
            settings.reset();
        }
        _ => return false,
    }

    settings.save();
    true
}

fn binds() -> String {
    api::binds(&[Bind::new("toggle", "CTRL + SUPER + SHIFT + T").description("Toggle Christmas tree")])
}

fn actions() -> String {
    api::actions(&[Action::new("toggle", "Toggle tree"), Action::new("reset", "Reset settings")])
}

fn main() -> ExitCode {
    let mut args = env::args().skip(1);
    let command = args.next().unwrap_or_default();

    let output = match command.as_str() {
        "info" => plugin().info(),
        "schemes" => api::schemes(&[]),
        "actions" => actions(),
        "binds" => binds(),
        "effects" => effects(),
        "window" => window(),
        "run" => {
            let action = args.next().unwrap_or_default();
            let target = args.next();
            let status = run(&action, target.as_deref());
            return if status == 0 { ExitCode::SUCCESS } else { ExitCode::FAILURE };
        }
        "event" => {
            let rest: Vec<String> = args.collect();
            let Some(event) = Event::parse(&rest) else {
                eprintln!("usage: event <control> <json>");
                return ExitCode::FAILURE;
            };

            if !apply_event(&event.control, &event.value) {
                eprintln!("unknown control: {}", event.control);
                return ExitCode::FAILURE;
            }

            return ExitCode::SUCCESS;
        }
        _ => {
            eprintln!("usage: {ID} info|effects|window|actions|binds|event|run");
            return ExitCode::FAILURE;
        }
    };

    println!("{output}");
    ExitCode::SUCCESS
}
