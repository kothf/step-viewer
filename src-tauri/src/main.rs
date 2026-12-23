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
use tauri::menu::{IconMenuItem, Menu, PredefinedMenuItem, Submenu};
use tauri::{AppHandle, Manager, RunEvent, State, WebviewWindow, Wry};
use tauri_plugin_dialog::{DialogExt, FilePath};

mod config;
mod flowjob;
mod import;
mod serve;

/// Files named on the command line at start (or opened from Finder before the page was up), until the page
/// takes them; `ready` once it has asked, so later files go straight to it.
struct Launch(Mutex<Vec<String>>, AtomicBool);

/// `--self-test <out.json>`: the page checks itself (src/selfTest.ts), writes the answers there and the app ends.
struct SelfTest {
    out: Option<PathBuf>,
    start: std::time::Instant,
}

fn self_test_arg(args: &[String]) -> Option<PathBuf> {
    args.iter().position(|a| a == "--self-test").and_then(|i| args.get(i + 1)).map(PathBuf::from)
}

fn files_in(args: &[String], cwd: &Path) -> Vec<String> {
    let skip = args.iter().position(|a| a == "--self-test").map(|i| i + 1);
    args.iter()
        .enumerate()
        .skip(1)
        .filter(|(i, a)| Some(*i) != skip && !a.starts_with('-'))
        .map(|(_, a)| a)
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
struct MenuItems(Mutex<HashMap<String, IconMenuItem<Wry>>>);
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
    /// The item's icon as coverage, 0..255 per pixel, `ICON` × `ICON` row by row (the page draws the same glyph
    /// its own menus show); painted here in the theme's text colour, so it reads on light and dark themes.
    icon: Option<Vec<u8>>,
}

const ICON: u32 = 16;

/// The colour menu text has in the window's GTK theme (RGB, 0..255); grey where it cannot be read.
fn text_colour(window: &WebviewWindow) -> [u8; 3] {
    #[cfg(target_os = "linux")]
    {
        use gtk::prelude::{ContainerExt, StyleContextExt, WidgetExt};
        // GTK is up once the window is (a menu item's own style, so a theme with dark menus on a light
        // window still gets light icons)
        if window.gtk_window().is_ok() {
            let menu = gtk::Menu::new();
            let item = gtk::MenuItem::with_label("x");
            menu.add(&item);
            let c = item.style_context().color(gtk::StateFlags::NORMAL);
            let b = |v: f64| (v.clamp(0.0, 1.0) * 255.0).round() as u8;
            return [b(c.red()), b(c.green()), b(c.blue())];
        }
    }
    let _ = window;
    [128, 128, 128]
}

/// The menu library builds an item with an icon as a box holding an image and a label, and leaves the label
/// without its item, so no shortcut is written beside it: tie each label to its item.
#[cfg(target_os = "linux")]
fn show_shortcuts(window: &WebviewWindow) {
    use gtk::prelude::{AccelLabelExt, Cast, ContainerExt, GtkMenuItemExt};
    let Ok(vbox) = window.default_vbox() else { return };
    let items = |c: &gtk::Container| c.children().into_iter().filter_map(|w| w.downcast::<gtk::MenuItem>().ok()).collect::<Vec<_>>();
    for bar in vbox.children().into_iter().filter_map(|w| w.downcast::<gtk::MenuBar>().ok()) {
        for top in items(bar.upcast_ref()) {
            let Some(menu) = top.submenu().and_then(|m| m.downcast::<gtk::Menu>().ok()) else { continue };
            for item in items(menu.upcast_ref()) {
                let Some(row) = item.children().into_iter().find_map(|w| w.downcast::<gtk::Box>().ok()) else { continue };
                for label in row.children().into_iter().filter_map(|w| w.downcast::<gtk::AccelLabel>().ok()) {
                    label.set_accel_widget(Some(&item));
                }
            }
        }
    }
}

fn icon_image(cover: &[u8], rgb: [u8; 3]) -> Option<tauri::image::Image<'static>> {
    if cover.len() != (ICON * ICON) as usize { return None; }
    let rgba = cover.iter().flat_map(|&a| [rgb[0], rgb[1], rgb[2], a]).collect::<Vec<_>>();
    Some(tauri::image::Image::new_owned(rgba, ICON, ICON))
}

/// A shortcut as the page writes it ("Ctrl+S") for the menu: ⌘ on macOS, Ctrl elsewhere.
fn accel(k: &str) -> String {
    k.split('+').map(|p| if p == "Ctrl" { "CmdOrCtrl" } else { p }).collect::<Vec<_>>().join("+")
}

/// Items the system makes itself (macOS: the application menu's Services/Hide…, and the text commands, so ⌘C and
/// ⌘V reach text fields). Elsewhere none: the page's own items stay.
fn system_item(app: &AppHandle, id: &str) -> Option<tauri::Result<PredefinedMenuItem<Wry>>> {
    if !cfg!(target_os = "macos") { return None; }
    Some(match id {
        "p:services" => PredefinedMenuItem::services(app, None),
        "p:hide" => PredefinedMenuItem::hide(app, None),
        "p:hideothers" => PredefinedMenuItem::hide_others(app, None),
        "p:showall" => PredefinedMenuItem::show_all(app, None),
        "p:minimize" => PredefinedMenuItem::minimize(app, None),
        "p:maximize" => PredefinedMenuItem::maximize(app, None),
        "p:fullscreen" => PredefinedMenuItem::fullscreen(app, None),
        "x:cut" => PredefinedMenuItem::cut(app, None),
        "x:copy" => PredefinedMenuItem::copy(app, None),
        "x:paste" => PredefinedMenuItem::paste(app, None),
        "x:selectall" => PredefinedMenuItem::select_all(app, None),
        _ => return None,
    })
}

#[tauri::command]
fn set_menu(app: AppHandle, window: WebviewWindow, items: State<MenuItems>, menus: Vec<MenuSpec>) -> Result<(), String> {
    let mut by_id = HashMap::new();
    let rgb = text_colour(&window);
    let bar = Menu::new(&app).map_err(err)?;
    for m in menus {
        let sub = Submenu::new(&app, &m.label, true).map_err(err)?;
        for it in m.items {
            match it.id {
                None => sub.append(&PredefinedMenuItem::separator(&app).map_err(err)?).map_err(err)?,
                Some(id) => {
                    if let Some(p) = system_item(&app, &id) {
                        sub.append(&p.map_err(err)?).map_err(err)?;
                        continue;
                    }
                    // system items the page asks for on macOS only
                    if id.starts_with("p:") { continue; }
                    let key = it.key.as_deref().map(accel);
                    let icon = it.icon.as_deref().and_then(|c| icon_image(c, rgb));
                    let item = IconMenuItem::with_id(&app, id.clone(), it.label.unwrap_or_default(), it.on.unwrap_or(true), icon, key.as_deref())
                        .map_err(err)?;
                    sub.append(&item).map_err(err)?;
                    by_id.insert(id, item);
                }
            }
        }
        bar.append(&sub).map_err(err)?;
    }
    // macOS has one menu bar for the app (no window menus); elsewhere the bar is the window's
    if cfg!(target_os = "macos") {
        app.set_menu(bar).map_err(err)?;
    } else {
        window.set_menu(bar).map_err(err)?;
        #[cfg(target_os = "linux")]
        show_shortcuts(&window);
    }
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

/// The window's title (the page's: document name · MöbiusCAD).
#[tauri::command]
fn set_title(window: WebviewWindow, title: String) -> Result<(), String> {
    window.set_title(&title).map_err(err)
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
    browse(&url).map_err(err)
}

/// A web address in the system's browser.
fn browse(url: &str) -> std::io::Result<()> {
    #[cfg(target_os = "windows")]
    let mut c = {
        use std::os::windows::process::CommandExt;
        let mut c = std::process::Command::new("rundll32");
        // no console window flashing up
        c.arg("url.dll,FileProtocolHandler").arg(url).creation_flags(0x0800_0000);
        c
    };
    #[cfg(target_os = "macos")]
    let mut c = {
        let mut c = std::process::Command::new("open");
        c.arg(url);
        c
    };
    #[cfg(not(any(target_os = "windows", target_os = "macos")))]
    let mut c = {
        let mut c = std::process::Command::new("xdg-open");
        c.arg(url);
        c
    };
    c.spawn().map(|_| ())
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
    launch.1.store(true, Ordering::SeqCst);
    std::mem::take(&mut *launch.0.lock().unwrap())
}

/// Files opened from outside after start: straight to the page once it has asked, else kept for it.
fn open_files(app: &AppHandle, files: Vec<String>) {
    if files.is_empty() { return; }
    let launch = app.state::<Launch>();
    if !launch.1.load(Ordering::SeqCst) {
        launch.0.lock().unwrap().extend(files);
        return;
    }
    if let Some(w) = app.get_webview_window("main") {
        let _ = w.unminimize();
        let _ = w.set_focus();
        let js = serde_json::to_string(&files).unwrap_or_else(|_| "[]".into());
        let _ = w.eval(&format!("window.__mcDesktopOpen && window.__mcDesktopOpen({js})"));
    }
}

#[derive(serde::Serialize)]
struct SelfTestInfo {
    /// ms from the start of the program to the page asking
    ms: f64,
    os: &'static str,
    arch: &'static str,
}

/// The self-test's settings when the app was started with `--self-test`, else null.
#[tauri::command]
fn self_test(st: State<SelfTest>) -> Option<SelfTestInfo> {
    st.out.as_ref()?;
    Some(SelfTestInfo { ms: st.start.elapsed().as_secs_f64() * 1000.0, os: std::env::consts::OS, arch: std::env::consts::ARCH })
}

/// The page's answers: written to the self-test's file, then the app ends.
#[tauri::command]
fn self_test_done(app: AppHandle, st: State<SelfTest>, may: State<MayClose>, json: String) -> Result<(), String> {
    let out = st.out.as_ref().ok_or("no self-test")?;
    std::fs::write(out, json).map_err(err)?;
    may.0.store(true, Ordering::SeqCst);
    app.exit(0);
    Ok(())
}

#[tauri::command]
async fn pick_open(app: tauri::AppHandle, window: tauri::WebviewWindow, multiple: bool, filters: Vec<Filter>, title: Option<String>) -> Vec<String> {
    // the dialog belongs to the app's window: without a parent the window manager may put it behind another program
    let mut d = app.dialog().file().set_parent(&window);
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
async fn pick_save(app: tauri::AppHandle, window: tauri::WebviewWindow, name: String, filters: Vec<Filter>, dir: Option<String>) -> Option<String> {
    let mut d = app.dialog().file().set_parent(&window).set_file_name(name);
    if let Some(dir) = dir { d = d.set_directory(dir); }
    for f in &filters {
        let e: Vec<&str> = f.exts.iter().map(|s| s.as_str()).collect();
        d = d.add_filter(&f.name, &e);
    }
    d.blocking_save_file().and_then(path_of)
}

#[tauri::command]
async fn pick_folder(app: tauri::AppHandle, window: tauri::WebviewWindow, dir: Option<String>) -> Option<String> {
    let mut d = app.dialog().file().set_parent(&window);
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
    // (a full disk or a refused rename leaves the old file, and the half-written copy is removed)
    let tmp = format!("{path}.mc-saving");
    let done = write_synced(&tmp, bytes).and_then(|_| std::fs::rename(&tmp, &path));
    if done.is_err() { let _ = std::fs::remove_file(&tmp); }
    done.map_err(err)
}

/// Writes a file and waits until the disk holds it, so a power cut after the rename cannot leave an empty file.
fn write_synced(path: &str, bytes: &[u8]) -> std::io::Result<()> {
    use std::io::Write;
    let mut f = std::fs::File::create(path)?;
    f.write_all(bytes)?;
    f.sync_all()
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
    // (WebView2 and WKWebView give it to an isolated page as they are.)
    #[cfg(target_os = "linux")]
    std::env::set_var("JSC_useSharedArrayBuffer", "1");
    let start = std::time::Instant::now();
    let cwd = std::env::current_dir().unwrap_or_default();
    let args: Vec<String> = std::env::args().collect();
    let test_out = self_test_arg(&args);
    if let Some(out) = test_out.clone() {
        // a self-test that never finishes still ends, saying so
        std::thread::spawn(move || {
            std::thread::sleep(std::time::Duration::from_secs(600));
            let _ = std::fs::write(&out, "{\"error\":\"timeout: the page did not finish its checks in 600 s\"}");
            std::process::exit(3);
        });
    }
    let app = tauri::Builder::default()
        .plugin(tauri_plugin_single_instance::init(|app, argv, cwd| {
            // a second launch (double-click on another file): its files open in this window
            let files = files_in(&argv, Path::new(&cwd));
            if let Some(w) = app.get_webview_window("main") {
                let _ = w.unminimize();
                let _ = w.set_focus();
            }
            open_files(app, files);
        }))
        .plugin(tauri_plugin_dialog::init())
        .plugin(tauri_plugin_window_state::Builder::default().build())
        .manage(Launch(Mutex::new(files_in(&args, &cwd)), AtomicBool::new(false)))
        .manage(SelfTest { out: test_out, start })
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
            let b = tauri::WebviewWindowBuilder::new(app, "main", tauri::WebviewUrl::External(url));
            // WebView2 loses the page's own drag and drop (feature tree, view palette, toolbox) while the
            // shell takes drops; Chromium hands a page dropped files by itself, so Windows leaves drops to it
            #[cfg(target_os = "windows")]
            let b = b.disable_drag_drop_handler();
            b.title("MöbiusCAD")
                .inner_size(1440.0, 900.0)
                .min_inner_size(800.0, 560.0)
                // the window shows only the app: any other address opens in the system browser
                .on_navigation(move |u| {
                    if u.origin() == own.origin() { return true; }
                    if matches!(u.scheme(), "http" | "https" | "mailto") {
                        let _ = browse(u.as_str());
                    }
                    false
                })
                .build()?;
            Ok(())
        })
        .invoke_handler(tauri::generate_handler![
            launch_files, pick_open, pick_save, pick_folder, read_file, write_file, list_dir, make_dir, remove, stat,
            set_menu, menu_state, quit, open_url, app_dir, self_test, self_test_done, set_title
        ])
        .build(tauri::generate_context!())
        .expect("error while starting MöbiusCAD");
    app.run(|app, ev| match ev {
        // macOS: files from Finder (double-click, Open With, dropped on the Dock icon), also the one that started the app
        #[cfg(target_os = "macos")]
        RunEvent::Opened { urls } => {
            let files = urls.iter().filter_map(|u| u.to_file_path().ok()).filter(|p| p.is_file()).map(|p| p.to_string_lossy().into_owned()).collect();
            open_files(app, files);
        }
        // ⌘Q or Quit in the Dock (macOS): ask about unsaved documents first, as closing the window does
        RunEvent::ExitRequested { code: None, api, .. } => {
            if app.state::<MayClose>().0.load(Ordering::SeqCst) { return; }
            if let Some(w) = app.get_webview_window("main") {
                api.prevent_exit();
                let _ = w.eval("window.__mcDesktopClose ? window.__mcDesktopClose() : window.__TAURI_INTERNALS__.invoke('quit')");
            }
        }
        _ => {}
    });
}
