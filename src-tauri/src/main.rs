// MöbiusCAD desktop: the web app (dist/step-viewer) in a native window. Everything runs locally, as in
// the browser. The shell adds what a page cannot have: files by path (open/save dialogs, saving back to
// the file that was opened, an assembly's folder without permission prompts), files given on the command
// line or by double-clicking (one window: a second launch hands its files to the first).
// src/desktop.ts is the page side: it turns these commands into File System Access handles.
#![cfg_attr(not(debug_assertions), windows_subsystem = "windows")]

use std::path::{Path, PathBuf};
use std::sync::Mutex;
use tauri::ipc::{InvokeBody, Request, Response};
use tauri::{Manager, State};
use tauri_plugin_dialog::{DialogExt, FilePath};

/// Files named on the command line at start, until the page takes them.
struct Launch(Mutex<Vec<String>>);

fn files_in(args: &[String], cwd: &Path) -> Vec<String> {
    args.iter()
        .skip(1)
        .filter(|a| !a.starts_with('-'))
        .map(|a| {
            let a = a.strip_prefix("file://").unwrap_or(a);
            let p = PathBuf::from(a);
            if p.is_absolute() { p } else { cwd.join(p) }
        })
        .filter(|p| p.is_file())
        .map(|p| p.to_string_lossy().into_owned())
        .collect()
}

fn path_of(f: FilePath) -> Option<String> {
    f.into_path().ok().map(|p| p.to_string_lossy().into_owned())
}

#[derive(serde::Deserialize)]
struct Filter {
    name: String,
    exts: Vec<String>,
}

#[derive(serde::Serialize)]
struct Entry {
    name: String,
    dir: bool,
}

#[derive(serde::Serialize)]
struct Stat {
    exists: bool,
    dir: bool,
    size: u64,
    mtime: f64,
}

fn err(e: impl std::fmt::Display) -> String { e.to_string() }

#[tauri::command]
fn launch_files(launch: State<Launch>) -> Vec<String> {
    std::mem::take(&mut *launch.0.lock().unwrap())
}

#[tauri::command]
async fn pick_open(app: tauri::AppHandle, multiple: bool, filters: Vec<Filter>, title: Option<String>) -> Vec<String> {
    let mut d = app.dialog().file();
    if let Some(t) = title { d = d.set_title(t); }
    for f in &filters {
        let e: Vec<&str> = f.exts.iter().map(|s| s.as_str()).collect();
        d = d.add_filter(&f.name, &e);
    }
    if multiple {
        d.blocking_pick_files().unwrap_or_default().into_iter().filter_map(path_of).collect()
    } else {
        d.blocking_pick_file().and_then(path_of).into_iter().collect()
    }
}

#[tauri::command]
async fn pick_save(app: tauri::AppHandle, name: String, filters: Vec<Filter>, dir: Option<String>) -> Option<String> {
    let mut d = app.dialog().file().set_file_name(name);
    if let Some(dir) = dir { d = d.set_directory(dir); }
    for f in &filters {
        let e: Vec<&str> = f.exts.iter().map(|s| s.as_str()).collect();
        d = d.add_filter(&f.name, &e);
    }
    d.blocking_save_file().and_then(path_of)
}

#[tauri::command]
async fn pick_folder(app: tauri::AppHandle, dir: Option<String>) -> Option<String> {
    let mut d = app.dialog().file();
    if let Some(dir) = dir { d = d.set_directory(dir); }
    d.blocking_pick_folder().and_then(path_of)
}

#[tauri::command]
async fn read_file(path: String) -> Result<Response, String> {
    std::fs::read(&path).map(Response::new).map_err(err)
}

/// The bytes come as the raw body, the path in the "path" header (percent-encoded).
#[tauri::command]
async fn write_file(request: Request<'_>) -> Result<(), String> {
    let raw = request.headers().get("path").ok_or("no path")?.to_str().map_err(err)?;
    let path = percent_decode(raw);
    let InvokeBody::Raw(bytes) = request.body() else { return Err("expected bytes".into()) };
    // write beside, then rename: a crash mid-write never leaves half a file
    let tmp = format!("{path}.mc-saving");
    std::fs::write(&tmp, bytes).map_err(err)?;
    std::fs::rename(&tmp, &path).map_err(err)
}

fn percent_decode(s: &str) -> String {
    let b = s.as_bytes();
    let mut out = Vec::with_capacity(b.len());
    let mut i = 0;
    while i < b.len() {
        if b[i] == b'%' && i + 2 < b.len() {
            if let Ok(v) = u8::from_str_radix(&s[i + 1..i + 3], 16) { out.push(v); i += 3; continue; }
        }
        out.push(b[i]);
        i += 1;
    }
    String::from_utf8_lossy(&out).into_owned()
}

#[tauri::command]
async fn list_dir(path: String) -> Result<Vec<Entry>, String> {
    let mut v = Vec::new();
    for e in std::fs::read_dir(&path).map_err(err)? {
        let e = e.map_err(err)?;
        let dir = e.file_type().map(|t| t.is_dir()).unwrap_or(false);
        v.push(Entry { name: e.file_name().to_string_lossy().into_owned(), dir });
    }
    v.sort_by(|a, b| a.name.cmp(&b.name));
    Ok(v)
}

#[tauri::command]
async fn make_dir(path: String) -> Result<(), String> { std::fs::create_dir_all(&path).map_err(err) }

#[tauri::command]
async fn remove(path: String, recursive: bool) -> Result<(), String> {
    let p = Path::new(&path);
    if p.is_dir() {
        if recursive { std::fs::remove_dir_all(p) } else { std::fs::remove_dir(p) }.map_err(err)
    } else {
        std::fs::remove_file(p).map_err(err)
    }
}

#[tauri::command]
async fn stat(path: String) -> Stat {
    match std::fs::metadata(&path) {
        Ok(m) => Stat {
            exists: true,
            dir: m.is_dir(),
            size: m.len(),
            mtime: m.modified().ok()
                .and_then(|t| t.duration_since(std::time::UNIX_EPOCH).ok())
                .map(|d| d.as_secs_f64() * 1000.0).unwrap_or(0.0),
        },
        Err(_) => Stat { exists: false, dir: false, size: 0, mtime: 0.0 },
    }
}

fn main() {
    let cwd = std::env::current_dir().unwrap_or_default();
    let args: Vec<String> = std::env::args().collect();
    tauri::Builder::default()
        .plugin(tauri_plugin_single_instance::init(|app, argv, cwd| {
            // a second launch (double-click on another file): its files open in this window
            let files = files_in(&argv, Path::new(&cwd));
            if let Some(w) = app.get_webview_window("main") {
                let _ = w.unminimize();
                let _ = w.set_focus();
                if !files.is_empty() {
                    let js = serde_json::to_string(&files).unwrap_or_else(|_| "[]".into());
                    let _ = w.eval(&format!("window.__mcDesktopOpen && window.__mcDesktopOpen({js})"));
                }
            }
        }))
        .plugin(tauri_plugin_dialog::init())
        .manage(Launch(Mutex::new(files_in(&args, &cwd))))
        .invoke_handler(tauri::generate_handler![
            launch_files, pick_open, pick_save, pick_folder, read_file, write_file, list_dir, make_dir, remove, stat
        ])
        .run(tauri::generate_context!())
        .expect("error while running MöbiusCAD");
}
