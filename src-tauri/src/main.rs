// MöbiusCAD desktop: the web app (dist/step-viewer) in a native window. Everything runs locally, as in
// the browser. The shell adds what a page cannot have: files by path (open/save dialogs, saving back to
// the file that was opened, an assembly's folder without permission prompts), files given on the command
// line or by double-clicking (one window: a second launch hands its files to the first).
// src/desktop.ts is the page side: it turns these commands into File System Access handles. The menu bar
// is native too: src/desktopMenu.ts sends its items (in the page's language) and gets the clicks back;
// the window keeps its size and place between runs, and closing it asks about unsaved documents.
#![cfg_attr(not(debug_assertions), windows_subsystem = "windows")]

use std::path::{Path, PathBuf};
use std::collections::HashMap;
use std::sync::Mutex;
use std::sync::atomic::{AtomicBool, Ordering};
use tauri::ipc::{InvokeBody, Request, Response};
use tauri::menu::{Menu, MenuItem, PredefinedMenuItem, Submenu};
use tauri::{AppHandle, Manager, State, WebviewWindow, Wry};
use tauri_plugin_dialog::{DialogExt, FilePath};

mod config;
mod flowjob;
mod import;
mod serve;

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

/// The menu bar's items by id, so the page can turn them on and off without building the menu again.
struct MenuItems(Mutex<HashMap<String, MenuItem<Wry>>>);
/// Set once the page has closed its documents: the next close request goes through.
struct MayClose(AtomicBool);

#[derive(serde::Deserialize)]
struct MenuSpec {
    label: String,
    items: Vec<ItemSpec>,
}

/// A menu item; no id = a separator. `key` is shown and works as a shortcut.
#[derive(serde::Deserialize)]
struct ItemSpec {
    id: Option<String>,
    label: Option<String>,
    key: Option<String>,
    on: Option<bool>,
}

#[tauri::command]
fn set_menu(app: AppHandle, window: WebviewWindow, items: State<MenuItems>, menus: Vec<MenuSpec>) -> Result<(), String> {
    let mut by_id = HashMap::new();
    let bar = Menu::new(&app).map_err(err)?;
    for m in menus {
        let sub = Submenu::new(&app, &m.label, true).map_err(err)?;
        for it in m.items {
            match it.id {
                None => sub.append(&PredefinedMenuItem::separator(&app).map_err(err)?).map_err(err)?,
                Some(id) => {
                    let item = MenuItem::with_id(&app, id.clone(), it.label.unwrap_or_default(), it.on.unwrap_or(true), it.key.as_deref())
                        .map_err(err)?;
                    sub.append(&item).map_err(err)?;
                    by_id.insert(id, item);
                }
            }
        }
        bar.append(&sub).map_err(err)?;
    }
    window.set_menu(bar).map_err(err)?;
    *items.0.lock().unwrap() = by_id;
    Ok(())
}

/// Turns items on and off (id → on).
#[tauri::command]
fn menu_state(items: State<MenuItems>, on: HashMap<String, bool>) {
    let items = items.0.lock().unwrap();
    for (id, v) in on {
        if let Some(it) = items.get(&id) { let _ = it.set_enabled(v); }
    }
}

/// The page has closed its documents (or there were none): close the window.
#[tauri::command]
fn quit(window: WebviewWindow, may: State<MayClose>) {
    may.0.store(true, Ordering::SeqCst);
    let _ = window.close();
}

/// Opens a web page in the system's browser (links in Help and About).
#[tauri::command]
fn open_url(url: String) -> Result<(), String> {
    if !(url.starts_with("https://") || url.starts_with("http://") || url.starts_with("mailto:")) {
        return Err("not a web address".into());
    }
    std::process::Command::new("xdg-open").arg(&url).spawn().map(|_| ()).map_err(err)
}

/// The app's own storage folder (what a browser's private file system is to the page), made when missing.
#[tauri::command]
fn app_dir(app: tauri::AppHandle) -> Result<String, String> {
    let d = app.path().app_data_dir().map_err(|e| e.to_string())?.join("files");
    std::fs::create_dir_all(&d).map_err(|e| e.to_string())?;
    Ok(d.to_string_lossy().into_owned())
}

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
    // SharedArrayBuffer is behind a JavaScriptCore option in WebKitGTK; the web process inherits it.
    // With the page cross-origin isolated (serve.rs) the analyses and the kernel pool use every core.
    std::env::set_var("JSC_useSharedArrayBuffer", "1");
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
        .plugin(tauri_plugin_window_state::Builder::default().build())
        .manage(Launch(Mutex::new(files_in(&args, &cwd))))
        .manage(MenuItems(Mutex::new(HashMap::new())))
        .manage(MayClose(AtomicBool::new(false)))
        .on_menu_event(|app, ev| {
            let Some(w) = app.get_webview_window("main") else { return };
            let id = ev.id().0.as_str();
            if id == "w:fullscreen" {
                let on = w.is_fullscreen().unwrap_or(false);
                let _ = w.set_fullscreen(!on);
                return;
            }
            let js = serde_json::to_string(id).unwrap_or_else(|_| "\"\"".into());
            let _ = w.eval(&format!("window.__mcDesktopMenu && window.__mcDesktopMenu({js})"));
        })
        .on_window_event(|window, ev| {
            if let tauri::WindowEvent::DragDrop(d) = ev {
                // files from the file manager: the page gets them as ordinary drag events (desktop.ts)
                let msg = match d {
                    tauri::DragDropEvent::Enter { paths, position } => serde_json::json!({ "k": "enter", "paths": paths, "x": position.x, "y": position.y }),
                    tauri::DragDropEvent::Over { position } => serde_json::json!({ "k": "over", "x": position.x, "y": position.y }),
                    tauri::DragDropEvent::Drop { paths, position } => serde_json::json!({ "k": "drop", "paths": paths, "x": position.x, "y": position.y }),
                    _ => serde_json::json!({ "k": "leave" }),
                };
                if let Some(w) = window.app_handle().get_webview_window(window.label()) {
                    let _ = w.eval(&format!("window.__mcDesktopDrag && window.__mcDesktopDrag({msg})"));
                }
                return;
            }
            if let tauri::WindowEvent::CloseRequested { api, .. } = ev {
                // the page asks about unsaved documents first, then calls `quit`; a page that is not
                // listening (still loading) lets the window close
                if window.state::<MayClose>().0.load(Ordering::SeqCst) { return; }
                if let Some(w) = window.app_handle().get_webview_window(window.label()) {
                    api.prevent_close();
                    let _ = w.eval("window.__mcDesktopClose ? window.__mcDesktopClose() : window.__TAURI_INTERNALS__.invoke('quit')");
                }
            }
        })
        .setup(|app| {
            let port = serve::start(app.handle());
            let home = format!("http://127.0.0.1:{port}/");
            let url: tauri::Url = home.parse().expect("app url");
            let own = url.clone();
            tauri::WebviewWindowBuilder::new(app, "main", tauri::WebviewUrl::External(url))
                .title("MöbiusCAD")
                .inner_size(1440.0, 900.0)
                .min_inner_size(800.0, 560.0)
                // the window shows only the app: any other address opens in the system browser
                .on_navigation(move |u| {
                    if u.origin() == own.origin() { return true; }
                    if matches!(u.scheme(), "http" | "https" | "mailto") {
                        let _ = std::process::Command::new("xdg-open").arg(u.as_str()).spawn();
                    }
                    false
                })
                .build()?;
            Ok(())
        })
        .invoke_handler(tauri::generate_handler![
            launch_files, pick_open, pick_save, pick_folder, read_file, write_file, list_dir, make_dir, remove, stat,
            set_menu, menu_state, quit, open_url, app_dir
        ])
        .run(tauri::generate_context!())
        .expect("error while running MöbiusCAD");
}
