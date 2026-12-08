//! The user's settings and material libraries in the config folder (src/userConfig.ts):
//! `$XDG_CONFIG_HOME/tech.aerocat.mobiuscad` (else `~/.config/…`; `MC_CONFIG_DIR` for tests) holds
//! `settings.json` (the app's localStorage keys) and `materials/<library>.json` (materials files the
//! picker can import and export too). /native/config reads them all; /native/config/save writes what changed.
use serde_json::{json, Value};
use std::io::Read;
use std::path::{Path, PathBuf};
use std::sync::Mutex;

static LOCK: Mutex<()> = Mutex::new(());
const MAX_FILE: u64 = 32 << 20;

pub fn dir() -> PathBuf {
    if let Some(d) = std::env::var_os("MC_CONFIG_DIR").filter(|d| !d.is_empty()) {
        return PathBuf::from(d);
    }
    let base = std::env::var_os("XDG_CONFIG_HOME")
        .filter(|d| !d.is_empty())
        .map(PathBuf::from)
        .unwrap_or_else(|| PathBuf::from(std::env::var_os("HOME").unwrap_or_else(|| ".".into())).join(".config"));
    base.join("tech.aerocat.mobiuscad")
}

/// A library file name the page may write or remove: one plain `.json` name inside materials/.
fn safe(name: &str) -> bool {
    name.len() <= 120 && name.ends_with(".json") && !name.starts_with('.') && !name.contains(['/', '\\', '\0'])
}

/// {dir, settings (null when there is no settings.json), libraries: [{file, text}]}.
pub fn load() -> String {
    let _g = LOCK.lock().unwrap();
    let d = dir();
    let settings: Value = std::fs::read_to_string(d.join("settings.json")).ok().and_then(|t| serde_json::from_str(&t).ok()).unwrap_or(Value::Null);
    let mut libs = vec![];
    if let Ok(rd) = std::fs::read_dir(d.join("materials")) {
        let mut names: Vec<String> = rd
            .filter_map(|e| e.ok())
            .filter(|e| e.metadata().map(|m| m.is_file() && m.len() <= MAX_FILE).unwrap_or(false))
            .filter_map(|e| e.file_name().into_string().ok())
            .filter(|n| safe(n))
            .collect();
        names.sort();
        for n in names {
            if let Ok(t) = std::fs::read_to_string(d.join("materials").join(&n)) {
                libs.push(json!({ "file": n, "text": t }));
            }
        }
    }
    json!({ "dir": d.to_string_lossy(), "settings": settings, "libraries": libs }).to_string()
}

fn write(p: &Path, text: &str) -> std::io::Result<()> {
    let tmp = p.with_extension("json.mc-saving");
    std::fs::write(&tmp, text)?;
    std::fs::rename(&tmp, p)
}

/// Body {settings?, libraries: [{file, text}], removed: [file]}.
pub fn save(body: &mut dyn Read) -> Result<(), String> {
    let mut s = String::new();
    body.take(64 << 20).read_to_string(&mut s).map_err(|e| e.to_string())?;
    let v: Value = serde_json::from_str(&s).map_err(|e| e.to_string())?;
    let _g = LOCK.lock().unwrap();
    let d = dir();
    std::fs::create_dir_all(&d).map_err(|e| e.to_string())?;
    if let Some(set) = v.get("settings").filter(|x| x.is_object()) {
        write(&d.join("settings.json"), &(serde_json::to_string_pretty(set).map_err(|e| e.to_string())? + "\n")).map_err(|e| e.to_string())?;
    }
    let m = d.join("materials");
    if let Some(libs) = v.get("libraries").and_then(|x| x.as_array()).filter(|a| !a.is_empty()) {
        std::fs::create_dir_all(&m).map_err(|e| e.to_string())?;
        for l in libs {
            let (Some(f), Some(t)) = (l.get("file").and_then(|x| x.as_str()), l.get("text").and_then(|x| x.as_str())) else { continue };
            if safe(f) {
                write(&m.join(f), t).map_err(|e| e.to_string())?;
            }
        }
    }
    if let Some(rm) = v.get("removed").and_then(|x| x.as_array()) {
        for f in rm.iter().filter_map(|x| x.as_str()).filter(|f| safe(f)) {
            let _ = std::fs::remove_file(m.join(f));
        }
    }
    Ok(())
}
